const common=require('./common');
const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
const skill=(keeper,key)=>clamp(Number(keeper.skill[key]) || 0,0,100);
function saveChance(keeper,power,distanceRatio=0,heightRatio=0){
  // Conditional on reaching the ball: skill matters independently of shot power.
  return clamp(0.12+skill(keeper,'saving')*0.006+skill(keeper,'agility')*0.001-Math.max(0,power)*0.0008-distanceRatio*0.18-heightRatio*0.10,0.05,0.90);
}
function isGoalThreat(match,keeper){
  const ball=match.ball,[width,height,goalWidth]=match.pitchSize;
  if(ball.kickType==='shot')return true;
  const end=ball.ballOverIterations?.at(-1);
  if(!end)return false;
  const top=keeper.originPOS[1]<height/2;
  if(top?end[1]>=0:end[1]<=height)return false;
  const dy=end[1]-ball.position[1],t=dy?((top?0:height)-ball.position[1])/dy:-1;
  const x=ball.position[0]+t*(end[0]-ball.position[0]);
  return t>=0&&t<=1&&Math.abs(x-width/2)<goalWidth/2;
}
function trySave(match,keeper,team,from,to){
  const ball=match.ball,[width,height]=match.pitchSize;
  if(keeper.position!=='GK'||!isGoalThreat(match,keeper)||(ball.lastTouch.teamID===team.teamID&&ball.kickType!=='deflection'))return false;
  const top=keeper.originPOS[1]<height/2,depth=height/20+5;
  const x=keeper.currentPOS[0],y=keeper.currentPOS[1];
  if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x-width/2)>width/10 || (top?y>depth:y<height-depth))return false;
  const dx=to[0]-from[0],dy=to[1]-from[1],length=dx*dx+dy*dy;
  const t=length?clamp(((x-from[0])*dx+(y-from[1])*dy)/length,0,1):0;
  const point=[from[0]+t*dx,from[1]+t*dy,(Number(from[2])||0)+t*((Number(to[2])||0)-(Number(from[2])||0))];
  const reachX=6+skill(keeper,'agility')*0.08,reachY=3+skill(keeper,'agility')*0.025;
  const distanceRatio=Math.hypot((point[0]-x)/reachX,((from[1]-y)+t*dy)/reachY);
  const reachHeight=(Number(keeper.height)||180)/10+skill(keeper,'jumping')/20;
  if(distanceRatio>1 || point[2]>reachHeight || point[2]<0)return false;
  ball.saveAttempts ||= [];
  if(ball.saveAttempts.includes(keeper.playerID))return false;
  ball.saveAttempts.push(keeper.playerID);
  if(!common.chance(saveChance(keeper,Number(ball.power)||0,distanceRatio,point[2]/reachHeight)))return false;
  common.removeBallFromAllPlayers(match);
  require('./setPositions').setGoalieHasBall(match,keeper);
  keeper.stats.saves=(keeper.stats.saves||0)+1;
  ball.kickType=null;ball.power=0;
  match.iterationLog.push(`ball saved by ${keeper.name} possession to ${team.name}`);
  match.endIteration=true;
  return true;
}
function movement(match,keeper){
  const [width,height,goalWidth]=match.pitchSize,ball=match.ball;
  const top=keeper.originPOS[1]<height/2,depth=height/20+5;
  const own=v=>top?v:height-v,grid=v=>Math.round(v*1048576)/1048576;
  const ballD=own(ball.position[1]),curD=own(keeper.currentPOS[1]);
  const targetD=Math.min(depth-2,8+Math.max(0,ballD)*0.025);
  let targetX=width/2+(ball.position[0]-width/2)*0.35;
  const last=ball.ballOverIterations?.at(-1);
  if(isGoalThreat(match,keeper)&&last){
    const dD=own(last[1])-ballD,t=dD?(targetD-ballD)/dD:-1;
    if(t>=0&&t<=1)targetX=ball.position[0]+t*(last[0]-ball.position[0]);
  }
  targetX=clamp(targetX,width/2-goalWidth/2+2,width/2+goalWidth/2-2);
  const step=1+skill(keeper,'agility')/100;
  if(keeper.fitness>20)keeper.fitness=common.round(keeper.fitness-0.003,6);
  const moveD=grid(curD+clamp(targetD-curD,-step,step))-curD;
  return [clamp(targetX-keeper.currentPOS[0],-step,step),top?moveD:-moveD];
}
module.exports={saveChance,trySave,movement,isGoalThreat};
