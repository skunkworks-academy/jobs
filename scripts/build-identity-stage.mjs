// Build a staging-only static artifact. Never modify the source site or Pages workflow.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const canonical=process.argv[2];
assert.ok(canonical,"Path to pinned Academy www checkout required");
const target="_identity-stage";
assert.ok(!fs.existsSync(target),"Remove prior staging build explicitly");
fs.mkdirSync(target);
for(const entry of ["assets","css","images","js","public","workspace","occupational-trades","index.html","month-1-checklist.html","favicon.ico"]){
  fs.cpSync(entry,path.join(target,entry),{recursive:true});
}
for(const name of ["academy-property-session.js","skunkworks-ui.js","academy-navigation-v11.js","skunkworks-footer.js","academy-brand-theme.css"]){
  fs.copyFileSync(path.join(canonical,"assets",name),path.join(target,"assets",name));
}
const pages=["index.html","workspace/index.html","occupational-trades/index.html","month-1-checklist.html"];
for(const page of pages){
  const file=path.join(target,page);
  let html=fs.readFileSync(file,"utf8");
  assert.ok(!html.includes('swa-identity-shell-session'),"Production must remain disabled");
  // Do not leak production canonical metadata or encourage indexing of staging.
  html=html.replace(/<meta name="robots"[^>]*>/ig,"").replace(/<link rel="canonical"[^>]*>/ig,"");
  // Install the pinned shell. A host guard makes the staging artifact inert if copied to another origin.
  html=html.replace(/<script[^>]*data-skunkworks-global-nav="v10"[^>]*><\/script>/i,[
    '<meta name="robots" content="noindex,nofollow">',
    '<link rel="stylesheet" href="/assets/academy-brand-theme.css" data-skunkworks-brand-theme="canonical">',
    '<script defer src="/assets/jobs-identity-stage.js"></script>',
    '<script defer src="/assets/academy-property-session.js" data-skunkworks-property-session="v1"></script>',
    '<script defer src="/assets/skunkworks-ui.js" data-skunkworks-ui="canonical"></script>',
    '<script defer src="/assets/skunkworks-footer.js" data-skunkworks-global-footer="canonical"></script>',
    '<script defer src="/assets/academy-navigation-v11.js" data-skunkworks-global-nav-runtime="v11"></script>'
  ].join("\n"));
  assert.ok(html.includes('jobs-identity-stage.js'),"Canonical shell include not found: "+page);
  fs.writeFileSync(file,html);
}
fs.writeFileSync(path.join(target,"assets/jobs-identity-stage.js"),\`
(function(){
  if(location.origin!=="https://jobs-identity-staging.skunkworksacademy.com") return;
  for(const name of ["swa-identity-shell-session","swa-identity-auto-bootstrap","swa-identity-coordinated-logout"]){
    var meta=document.createElement("meta");meta.name=name;meta.content="enabled";document.head.appendChild(meta);
  }
})();
\`);
fs.writeFileSync(path.join(target,"robots.txt"),"User-agent: *\nDisallow: /\n");
console.log("Prepared isolated Jobs staging artifact. Production unchanged.");
