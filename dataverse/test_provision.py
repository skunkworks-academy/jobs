import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock
from provision import ENVIRONMENT, TABLES, LOOKUPS, run, inspect_table


class JobsSchemaTests(unittest.TestCase):
    def setUp(self):
        self.client = MagicMock()
        self.client.records.list.return_value.first.return_value = {
            "solutionid": "solution", "_publisherid_value": "publisher", "ismanaged": False
        }
        self.client.records.retrieve.return_value = {"uniquename": "academy", "customizationprefix": "sw"}
        self.client.tables.get.return_value = None
        self.args = SimpleNamespace(environment=ENVIRONMENT, solution="AcademyJobs", publisher=None, apply=False)

    def test_plan_reads_metadata_without_creating_records_or_schema(self):
        run(self.client, self.args)
        self.client.records.create.assert_not_called()
        self.client.tables.create.assert_not_called()
        self.client.tables.create_lookup_field.assert_not_called()

    def test_apply_uses_solution_publisher_and_only_creates_metadata(self):
        specs = {"string": "String", "bool": "Boolean", "datetime": "DateTime"}
        def columns(table, typed=True):
            fields = {"Name": "string", **TABLES[table.split("_")[1]][1]}
            return [{"LogicalName": "sw_" + key.lower(), "AttributeType": specs[spec if isinstance(spec, str) else spec["type"]], "MaxLength": 1000} for key, spec in fields.items()]
        self.client.tables.list_columns.side_effect = columns
        self.args.apply = True
        run(self.client, self.args)
        self.assertEqual(self.client.tables.create.call_count, len(TABLES))
        self.assertEqual(self.client.tables.create_lookup_field.call_count, len(LOOKUPS))
        for call in self.client.tables.create.call_args_list:
            self.assertEqual(call.kwargs["solution"], self.args.solution)
            self.assertEqual(call.kwargs["primary_column"], "sw_Name")
        for call in self.client.tables.create_lookup_field.call_args_list:
            self.assertEqual(call.kwargs["cascade_delete"], "Restrict")
        self.client.records.create.assert_not_called()

    def test_short_existing_description_is_rejected(self):
        self.client.tables.list_columns.return_value = [{"LogicalName": "sw_summary", "AttributeType": "String", "MaxLength": 100}]
        with self.assertRaisesRegex(ValueError, "at least 1000"):
            inspect_table(self.client, "sw_JobVacancy", {"Summary": {"type": "string", "max_length": 1000}}, "sw")

    def test_managed_solution_is_read_only(self):
        self.client.records.list.return_value.first.return_value["ismanaged"] = True
        self.args.apply = True
        with self.assertRaisesRegex(ValueError, "unmanaged"):
            run(self.client, self.args)
        self.client.tables.create.assert_not_called()


if __name__ == "__main__":
    unittest.main()
