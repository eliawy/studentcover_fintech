
const test=require("node:test"),assert=require("node:assert/strict");
const i=require("../../frontend/public/app/intake.js");
test("paid work determines whether foreign work needs separate review",()=>{
 assert.equal(i.visibility({work:"Working abroad only"}).foreign,true);
 assert.equal(i.route({work:"Working abroad only"}),"coordinate");
 assert.equal(i.route({work:"Working in Switzerland",remoteWork:"Yes"}),"coordinate");
 assert.equal(i.route({work:"Working in Switzerland",remoteWork:"Not sure"}),"unclear");
 assert.equal(i.route({work:"No paid work",remoteWork:"Yes"}),"no-work");
});
test("follow-ups depend on housing, existing cover and travel",()=>{
 const v=i.visibility({policy:"No current cover",housing:"Shared flat",plansTrip:"No"});
 assert.equal(v.policy,false);assert.equal(v.dwelling,true);assert.equal(v.trip,false);
 assert.equal(i.visibility({plansTrip:"Yes"}).trip,true);
});
test("adviser import fills blank fields without overriding entered facts",()=>{
 let result=i.merge({work:"No paid work",plansTrip:"No",workNote:"Own note"},{work:"Italy",existing:"Sample policy",trip:31});
 assert.equal(result.profile.work,"No paid work");assert.equal(result.profile.workNote,"Own note");
 assert.equal(result.profile.leisureDays,undefined);assert.equal(result.profile.existingNote,"Sample policy");
 assert.equal(i.merge({}, {trip:31}).profile.leisureDays,"31");
});
