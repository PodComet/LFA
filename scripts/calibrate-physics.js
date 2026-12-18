// Read-only matched experiments; each seed is the independent unit of comparison.
const fs=require('fs'),path=require('path');
const {engineChild}=require('../lib/web-simulation');
const {isLegalFinal}=require('../rules');
const {parseCalibrationArgs}=require('../lib/calibration-args');
const {values,workers,outputDefaulted}=parseCalibrationArgs(process.argv.slice(2),[{name:'root',default:path.join(__dirname,'..')},{name:'output',default:null},{name:'count',default:'32'},{name:'seedStart',default:'73000'}],{defaultWorkers:4});
const root=path.resolve(values.root);
const output=path.resolve(values.output || path.join(root,'docs/physics-calibration.json'));
if(outputDefaulted)console.warn('Writing results into the tracked default '+output+' - pass an output path to keep the repo clean');
const count=Number(values.count),seedStart=Number(values.seedStart);
if(!Number.isInteger(count)||count<2||!Number.isInteger(seedStart))throw Error('Use an integer seed count >=2 and seed start');
const source=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/runtime/league.json'),'utf8'));
const pitch=JSON.parse(fs.readFileSync(path.join(root,'data/pitch.json'),'utf8'));
function squad(label,saving){
  const team=structuredClone(source.teams.find(t=>t.players.length>=8));team.name=label;team.id='calibration-'+label;team.coach=null;team.rating='70';
  team.players.forEach((p,i)=>{p.id=label+'-'+i;p.name=label+' Player '+i;p.fitness=100;p.rating='70';p.injured=false;for(const key of Object.keys(p.skill))p.skill[key]='70';if(p.position==='GK')p.skill.saving=String(saving);});
  return team;
}
const cases=[];
for(let index=0;index<count;index++)for(const saving of [55,70,90])for(const mirrorPitch of [false,true])cases.push({index,saving,mirrorPitch,input:{home:squad('A',saving),away:squad('B',70),pitch,seed:seedStart+index,homeFirst:index%2===0,mirrorPitch,neutral:true,recordTraces:false}});
const rows=[];let cursor=0;
function mean(values){return values.length?values.reduce((n,x)=>n+x,0)/values.length:null;}
function interval(values){const avg=mean(values);if(values.length<2)return null;const variance=values.reduce((n,x)=>n+(x-avg)**2,0)/(values.length-1),h=2*Math.sqrt(variance/values.length);return {mean:avg,approximate95:[avg-h,avg+h],independentSeeds:values.length};}
function summary(){
  const valid=rows.filter(r=>!r.error),tiers={};
  for(const saving of [55,70,90]){const group=valid.filter(r=>r.saving===saving);tiers[saving]={matches:group.length,wins:group.filter(r=>r.score[0]>r.score[1]).length,draws:group.filter(r=>r.score[0]===r.score[1]).length,meanGoalsFor:mean(group.map(r=>r.score[0])),meanGoalsAgainst:mean(group.map(r=>r.score[1])),meanSaves:mean(group.map(r=>r.saves[0])),meanSeconds:mean(group.map(r=>r.seconds))};}
  const keeper=[],direction=[],kickoff=[];
  for(let index=0;index<count;index++){
    const group=valid.filter(r=>r.index===index),low=group.filter(r=>r.saving===55),high=group.filter(r=>r.saving===90),equal=group.filter(r=>r.saving===70);
    if(low.length===2&&high.length===2)keeper.push(mean(low.map(r=>r.score[1]))-mean(high.map(r=>r.score[1])));
    if(equal.length===2){const normal=equal.find(r=>!r.mirrorPitch),mirror=equal.find(r=>r.mirrorPitch);direction.push(((normal.score[0]-normal.score[1])-(mirror.score[0]-mirror.score[1]))*(index%2===0?1:-1));kickoff.push(mean(equal.map(r=>(r.score[0]-r.score[1])*(index%2===0?1:-1))));}
  }
  return {seedStart,seeds:count,planned:cases.length,completed:rows.length,failures:rows.filter(r=>r.error).length,note:'Equal squads except A keeper saving. Same seeds, both ends, same kickoff owner. Direction measures change in A goal difference for attacking down versus up. Kickoff measures mean kickoff-team goal difference, averaged over both ends. Positive keeper benefit means fewer goals conceded with saving 90 than 55. Approximate intervals cluster the mirrored comparisons by seed. Synthetic sensitivity check, not a real-world realism claim.',tiers,keeperBenefit:interval(keeper),directionEffect:interval(direction),kickoffEffect:interval(kickoff),rows};
}
async function worker(){while(cursor<cases.length){const c=cases[cursor++],start=Date.now();let row={index:c.index,seed:c.input.seed,saving:c.saving,mirrorPitch:c.mirrorPitch};try{const m=await engineChild(c.input,{root,timeout:60000});if(!isLegalFinal(...m.score))throw Error('Illegal score');row={...row,score:m.score,iterations:m.iterations,saves:m.observedStats.map(ps=>ps.reduce((n,p)=>n+(p.stats.saves||0),0)),shots:m.observedStats.map(ps=>ps.reduce((n,p)=>n+(p.stats.shots?.total||0),0)),homeAttacksDown:m.homeAttacksDown};}catch(e){row.error=e.message.slice(0,300);}row.seconds=(Date.now()-start)/1000;rows.push(row);fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(summary(),null,2));if(rows.length%24===0)console.log(rows.length+'/'+cases.length);}}
Promise.all(Array.from({length:workers},()=>worker())).then(()=>{console.log(JSON.stringify({...summary(),rows:undefined},null,2));if(rows.some(r=>r.error))process.exitCode=1;}).catch(e=>{console.error(e);process.exitCode=1;});
