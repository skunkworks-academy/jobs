"""Plan or provision the Academy Jobs schema in the specified Dataverse solution."""
import argparse
import re

ENVIRONMENT = "https://sw.crm14.dynamics.com"
TABLES = {
    "JobProfile": ("Jobs candidate", {
        "Email": "string", "Target": "string", "Location": "string",
        "Consent": "string", "ConsentOn": "datetime",
    }),
    "JobVacancy": ("Jobs vacancy", {
        "Employer": "string", "Location": "string", "Open": "bool",
        "Summary": {"type": "string", "max_length": 1000, "display_name": "Role description"},
    }),
    "JobEntry": ("Jobs activity", {
        "Employer": "string", "Source": "string", "Stage": "string", "NextAction": "string",
        "FollowUp": "string", "Applicant": "string", "ContactEmail": "string",
    }),
}
LOOKUPS = {"Candidate": "JobProfile", "Vacancy": "JobVacancy"}
TYPES = {"string": "String", "datetime": "DateTime", "bool": "Boolean"}


def identifier(value):
    if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*", value):
        raise argparse.ArgumentTypeError("Use the Dataverse unique name.")
    return value


def tenant_identifier(value):
    """The tenant must be read from the target environment's Entra directory, never guessed."""
    if not re.fullmatch(r"[0-9A-Fa-f]{8}-(?:[0-9A-Fa-f]{4}-){3}[0-9A-Fa-f]{12}", value):
        raise argparse.ArgumentTypeError("Supply the verified Microsoft Entra directory ID (UUID).")
    return value.lower()


def guard_target(args):
    """Reject other Dataverse organisations before any metadata request or write."""
    if args.environment != ENVIRONMENT:
        raise ValueError(
            "Refusing a non-target environment. Academy Jobs is pinned to "
            + ENVIRONMENT + ". The default organisation is not an approved target."
        )
    if args.apply and not getattr(args, "confirm_target", False):
        raise ValueError(
            "--apply requires --confirm-target after checking the actual "
            "environment URL, tenant ID, solution and publisher."
        )


def inspect_table(client, table, columns, prefix):
    metadata = client.tables.list_columns(table, typed=True)
    by_name = {column["LogicalName"]: column for column in metadata}
    missing = {}
    for key, spec in columns.items():
        name = prefix + "_" + key
        column = by_name.get(name.lower())
        if column is None:
            missing[name] = spec
            continue
        kind = spec if isinstance(spec, str) else spec["type"]
        if column["AttributeType"] != TYPES[kind]:
            raise ValueError(f"Unexpected type for {name}. Review the existing solution.")
        length = spec.get("max_length", 100) if isinstance(spec, dict) else 100
        if kind == "string" and int(column.get("MaxLength", 0)) < length:
            raise ValueError(f"Column {name} needs at least {length} characters.")
    return missing


def run(client, args):
    guard_target(args)
    solution = client.records.list("solution", filter=f"uniquename eq '{args.solution}'",
                                   select=["solutionid", "_publisherid_value", "ismanaged"], top=1).first()
    if solution:
        if solution["ismanaged"]:
            raise ValueError("Select the unmanaged source solution.")
        publisher = client.records.retrieve("publisher", solution["_publisherid_value"],
                                            select=["uniquename", "customizationprefix"])
        if args.publisher and publisher["uniquename"] != args.publisher:
            raise ValueError("The selected solution belongs to a different publisher.")
    elif args.publisher:
        publisher = client.records.list("publisher", filter=f"uniquename eq '{args.publisher}'",
                                        select=["publisherid", "customizationprefix"], top=1).first()
        if not publisher:
            raise ValueError("Publisher was not found. Supply an existing publisher unique name.")
        print(f"Create solution {args.solution} under {args.publisher}")
        if args.apply:
            client.records.create("solution", {"uniquename": args.solution, "friendlyname": "Skunkworks Academy Jobs",
                                  "version": "1.0.0.0", "publisherid@odata.bind": f"/publishers({publisher['publisherid']})"})
    else:
        raise ValueError("Select an existing solution or supply --publisher for a new solution.")

    prefix = publisher["customizationprefix"]
    if not re.fullmatch(r"[a-z][a-z0-9]{0,7}", prefix):
        raise ValueError("The publisher prefix is incompatible with the portal configuration.")
    print(f"Environment {args.environment} | solution {args.solution} | JOBS_DATAVERSE_PREFIX={prefix}")
    for suffix, (label, columns) in TABLES.items():
        table = f"{prefix}_{suffix}"
        info = client.tables.get(table)
        if not info:
            print(f"Create {table} and {len(columns)} additional columns")
            if args.apply:
                client.tables.create(table, {f"{prefix}_{key}": spec for key, spec in columns.items()},
                                     primary_column=f"{prefix}_Name", display_name=label, solution=args.solution)
            else:
                continue
        elif solution:
            logical = table.lower()
            entity = client.tables.list(filter=f"LogicalName eq '{logical}'", select=["MetadataId"])[0]
            component = client.records.list("solutioncomponent",
                filter=f"_solutionid_value eq {solution['solutionid']} and componenttype eq 1 and objectid eq {entity['MetadataId']}",
                select=["solutioncomponentid"], top=1).first()
            if not component:
                raise ValueError(f"{table} exists outside the selected solution. Review it before reuse.")
        else:
            raise ValueError(f"{table} already exists. Select its owning solution.")
        missing = inspect_table(client, table, {"Name": "string", **columns}, prefix)
        if missing:
            # Incompatible/partial previous schemas need review before updating the owning solution.
            raise ValueError(f"{table} is missing {', '.join(missing)}. Restore those columns in {args.solution} and rerun.")
        print(f"Verified {table}")

    entry = f"{prefix}_JobEntry"
    for field, target in LOOKUPS.items():
        name = f"{prefix}_{field}"
        target_table = f"{prefix}_{target}"
        lookup = client.tables.get_column(entry, name) if client.tables.get(entry) else None
        if lookup:
            relationships = client.tables.list_table_relationships(entry)
            if not any(r.get("ReferencingAttribute") == name.lower() and
                       r.get("ReferencedEntity") == target_table.lower() for r in relationships):
                raise ValueError(f"{name} does not reference {target_table}.")
        else:
            print(f"Create {entry}.{name} lookup to {target_table}")
            if args.apply:
                client.tables.create_lookup_field(entry, name, target_table, display_name=field,
                                                  required=field == "Candidate", cascade_delete="Restrict",
                                                  solution=args.solution)
    if not args.apply:
        print("Read-only plan complete.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--environment", default=ENVIRONMENT)
    parser.add_argument("--solution", type=identifier, default="SkunkworksAcademyJobs")
    parser.add_argument("--publisher", type=identifier, help="Existing publisher for a new solution")
    parser.add_argument("--tenant-id", type=tenant_identifier, required=True,
                        help="Verified Entra tenant/directory ID for the target environment.")
    parser.add_argument("--apply", action="store_true", help="Create missing components")
    parser.add_argument("--confirm-target", action="store_true",
                        help="Explicitly confirm the checked environment, tenant, solution and publisher before --apply.")
    args = parser.parse_args()
    try:
        guard_target(args)
    except ValueError as error:
        parser.error(str(error))
    from azure.identity import AzureCliCredential
    from PowerPlatform.Dataverse.client import DataverseClient

    # Directory affinity is explicit. Never infer tenant ID from the hostname
    # or fall back to another account's active Azure CLI subscription.
    credential = AzureCliCredential(tenant_id=args.tenant_id)
    with DataverseClient(args.environment, credential) as client:
        run(client, args)


if __name__ == "__main__":
    main()
