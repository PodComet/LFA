// Coarse, bounded spatial summaries; these are measurements, not event probabilities.
function createTelemetry(pitch, homeFirst=true, homeAttacksDown=homeFirst) {
  const grids=[{},{}], territory=[];
  function sample(md,it) {
    const teams=homeFirst?[md.kickOffTeam,md.secondTeam]:[md.secondTeam,md.kickOffTeam];
    for(const [side,t] of teams.entries())for(const p of t.players){const [x,y]=p.currentPOS;const ownGoalTop=(side===0)===homeAttacksDown,v=y*12/pitch.pitchHeight;if(!Number.isFinite(x)||!Number.isFinite(y))continue;const grid=grids[side][p.name] ||= Array(96).fill(0);const col=Math.max(0,Math.min(7,Math.floor(x/pitch.pitchWidth*8))),row=Math.max(0,Math.min(11,ownGoalTop?Math.ceil(v)-1:Math.floor(v)));grid[row*8+col]++;}
    const y=Number(md.ball.position[1]);if(Number.isFinite(y))territory.push({it,home:homeAttacksDown?y/pitch.pitchHeight:1-y/pitch.pitchHeight});
  }
  function result(){const size=Math.max(1,Math.ceil(territory.length/20)),windows=[];for(let i=0;i<territory.length;i+=size){const items=territory.slice(i,i+size);windows.push({iteration:items.at(-1).it,homeTerritory:items.reduce((a,b)=>a+b.home,0)/items.length})}return {heatmaps:grids,territory:windows};}
  return {sample,result};
}
module.exports={createTelemetry};
