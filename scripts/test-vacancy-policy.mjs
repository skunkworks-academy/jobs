import test from "node:test";
import assert from "node:assert/strict";
import { errors, feedErrors, currentEntries, pendingReviewer, checks, validHttps } from "../js/vacancy-policy.mjs";
const now = Date.parse("2026-11-29T10:00:00Z");
const approved = () => ({
  id:"synthetic-role-1",title:"Synthetic role",employer:"Synthetic employer",location:"South Africa",
  applyUrl:"https://careers.synthetic-company.com/job/1",sourceUrl:"https://careers.synthetic-company.com/job/1",
  reviewedAt:"2026-11-28",reviewedBy:"synthetic-reviewer",expiresAt:"2026-11-30",
  approval:{status:"approved",sourceType:"employer",...Object.fromEntries(checks.map(k=>[k,true]))}
});
const valid = item => errors(item,{now}).length === 0;
test("approved shape passes; empty feed is valid",()=>{assert.ok(valid(approved()));assert.deepEqual(feedErrors([],{now}),[]);});
test("pending candidate passes only candidate intake",()=>{const x=approved();delete x.approval;x.reviewedBy=pendingReviewer;assert.deepEqual(errors(x,{now,mode:"candidate"}),[]);assert.ok(!valid(x));});
test("missing/false approval and AI identity fail closed",()=>{const x=approved();delete x.approval;assert.ok(!valid(x));const y=approved();y.approval.noPlacementFee=false;assert.ok(!valid(y));assert.ok(!valid({...approved(),reviewedBy:pendingReviewer}));});
test("approved record cannot enter pending intake",()=>assert.ok(errors(approved(),{now,mode:"candidate"}).length));
test("invalid calendar dates and review dates fail",()=>{for(const x of ["2026-02-30","2026-11-31","2026-12-01"])assert.ok(!valid({...approved(),reviewedAt:x}));assert.ok(!valid({...approved(),expiresAt:"2026-11-31"}));});
test("exact UTC cutoff, expiry date and invalid timestamps",()=>{const x={...approved(),expiresAt:"2026-11-29",closesAt:"2026-11-29T09:59:59Z"};assert.ok(!valid(x));assert.deepEqual(currentEntries([x],now),[]);assert.ok(valid({...x,closesAt:"2026-11-29T10:00:00Z"}));assert.ok(!valid({...x,closesAt:"2026-11-30T10:00:00Z"}));assert.ok(!valid({...x,closesAt:"2026-11-29T24:00:00Z"}));});
test("stale records are suppressed, not a structural deployment failure",()=>{const x={...approved(),reviewedAt:"2026-10-01"};assert.ok(!valid(x));assert.deepEqual(feedErrors([x],{now,allowInactive:true}),[]);assert.deepEqual(currentEntries([x],now),[]);});
test("duplicate ids and duplicate role identities rejected",()=>{const x=approved();assert.ok(feedErrors([x,x],{now}).length);assert.ok(feedErrors([x,{...x,id:"synthetic-role-2",title:" SYNTHETIC ROLE "}],{now}).some(e=>e.includes("duplicate employer")));});
test("unsafe URL forms rejected",()=>{for(const url of ["http://careers.company.com","https://localhost","https://127.0.0.1","https://foo.internal","https://a:b@company.com","https://company.com:8443","https://example.com/job"])assert.equal(validHttps(url),false,url);});
test("invalid work mode and unexpected applicant fields fail",()=>{assert.ok(!valid({...approved(),workMode:"Anywhere"}));assert.ok(!valid({...approved(),applicantEmail:"synthetic"}));});
test("browser rejects an entire malformed or pending feed",()=>{assert.throws(()=>currentEntries([approved(),{...approved(),reviewedBy:pendingReviewer}],now));assert.throws(()=>currentEntries({},now));});
