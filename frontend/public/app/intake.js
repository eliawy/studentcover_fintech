
(function(factory){
 if(typeof module==="object"&&module.exports)module.exports=factory();
 else window.StudentCoverIntake=factory();
})(function(){
 const work=["No paid work","Working in Switzerland","Working abroad only","Working in Switzerland and abroad","Unsure"];
 function route({work:w,remoteWork}) {
  if(w===work[2]||w===work[3]||(w===work[1]&&remoteWork==="Yes"))return "coordinate";
  if(w===work[1]&&remoteWork==="Not sure")return "unclear";
  if(w===work[1])return "swiss";
  return w===work[0]?"no-work":"unclear";
 }
 function visibility(p){
  const paid=work.slice(1,4).includes(p.work);
  return {paid,foreign:paid&&route(p)==="coordinate",policy:!!p.policy&&!["No current cover","Unsure"].includes(p.policy),
   dwelling:["Shared flat","University housing"].includes(p.housing),trip:p.plansTrip==="Yes",canton:p.home==="Another canton"};
 }
 function merge(profile,notes={}){
  const result={...profile};let count=0;
  for(const [to,from] of [["workNote","work"],["existingNote","existing"],["activities","activities"]]){
   if(!result[to]&&typeof notes[from]==="string"&&notes[from].trim()){result[to]=notes[from].trim().slice(0,600);count++;}
  }
  if((!result.plansTrip||result.plansTrip==="Yes")&&!result.leisureDays&&Number.isInteger(notes.trip)&&notes.trip>0&&notes.trip<=999){
   result.plansTrip="Yes";result.leisureDays=String(notes.trip);count++;
  }
  return {profile:result,count};
 }
 return {work,route,visibility,merge};
});
