// Short-solution 3x3x3 solver: Kociemba two-phase search, written from the
// cubie geometry up. Phase 1 drives twist/flip/slice coordinates into the
// subgroup G1 = <U,D,R2,L2,F2,B2>; phase 2 solves inside G1. Instead of
// stopping at the first solution, the search enumerates phase-1 prefixes of
// increasing length and keeps the shortest complete solution found within a
// fixed node budget (work-budgeted, never clock-budgeted, so two executions
// on the same set answer byte for byte). Entry for make.fun
// rubiks-cube-solver-01-run-20261206; practice mean 18.8 moves.
//
// Input : /input/<id>/cube.txt   54 facelets, faces U R F D L B (Kociemba order)
// Output: /output/<id>/solution.txt   moves in half-turn metric
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';
// Outward normals, x=R, y=U, z=F.
const NORMAL = [[0,1,0],[1,0,0],[0,0,1],[0,-1,0],[-1,0,0],[0,0,-1]];
// Corner positions URF UFL ULB UBR DFR DLF DBL DRB; edge positions
// UR UF UL UB DR DF DL DB FR FL BL BR.
const CPOS = [[1,1,1],[-1,1,1],[-1,1,-1],[1,1,-1],[1,-1,1],[-1,-1,1],[-1,-1,-1],[1,-1,-1]];
const EPOS = [[1,1,0],[0,1,1],[-1,1,0],[0,1,-1],[1,-1,0],[0,-1,1],[-1,-1,0],[0,-1,-1],[1,0,1],[-1,0,1],[-1,0,-1],[1,0,-1]];
// Sticker directions of each position, primary (U/D, or F/B for slice edges) first.
const CDIR = [[0,1,2],[0,2,4],[0,4,5],[0,5,1],[3,2,1],[3,4,2],[3,5,4],[3,1,5]];
const EDIR = [[0,1],[0,2],[0,4],[0,5],[3,1],[3,2],[3,4],[3,5],[2,1],[2,4],[5,4],[5,1]];

const key3 = (v) => (v[0]+1) + 3*(v[1]+1) + 9*(v[2]+1);
const cIndex = new Map(CPOS.map((p,i)=>[key3(p),i]));
const eIndex = new Map(EPOS.map((p,i)=>[key3(p),i]));

// Rotate v by -90 degrees about unit axis a (clockwise seen from the tip of a).
function rotCW(a, v) {
  const cx = a[1]*v[2]-a[2]*v[1], cy = a[2]*v[0]-a[0]*v[2], cz = a[0]*v[1]-a[1]*v[0];
  const d = a[0]*v[0]+a[1]*v[1]+a[2]*v[2];
  return [a[0]*d-cx, a[1]*d-cy, a[2]*d-cz];
}

// One quarter turn of `face` as a cubie move: src[to] = position the cubie
// came from, delta[to] = orientation it gains.
function quarterMove(face) {
  const a = NORMAL[face];
  const build = (pos, dirs, index) => {
    const src = pos.map((_,i)=>i), delta = pos.map(()=>0);
    for (let from = 0; from < pos.length; from++) {
      const p = pos[from];
      if (a[0]*p[0]+a[1]*p[1]+a[2]*p[2] !== 1) continue;
      const to = index.get(key3(rotCW(a,p)));
      src[to] = from;
      const prim = rotCW(a, NORMAL[dirs[from][0]]);
      delta[to] = dirs[to].findIndex((f)=>NORMAL[f][0]===prim[0]&&NORMAL[f][1]===prim[1]&&NORMAL[f][2]===prim[2]);
    }
    return [src, delta];
  };
  const [cs, cd] = build(CPOS, CDIR, cIndex);
  const [es, ed] = build(EPOS, EDIR, eIndex);
  return { cs, cd, es, ed };
}
function compose(m, n) { // apply m, then n
  const cs=[], cd=[], es=[], ed=[];
  for (let to=0;to<8;to++){ const f=n.cs[to]; cs[to]=m.cs[f]; cd[to]=(m.cd[f]+n.cd[to])%3; }
  for (let to=0;to<12;to++){ const f=n.es[to]; es[to]=m.es[f]; ed[to]=(m.ed[f]+n.ed[to])&1; }
  return { cs, cd, es, ed };
}
// MOVES[face*3 + power-1], power 1=quarter, 2=half, 3=counter-quarter.
const MOVES = [];
for (let face=0;face<6;face++){
  const q = quarterMove(face), h = compose(q,q);
  MOVES.push(q, h, compose(h,q));
}
const PHASE2 = [0,1,2, 9,10,11, 4,13,7,16]; // U U2 U' D D2 D' R2 L2 F2 B2

// ---- facelet string -> cubie state ----
const FACE_AXES = [ // [right, down] page axes per face, Kociemba net
  [[1,0,0],[0,0,1]], [[0,0,-1],[0,-1,0]], [[1,0,0],[0,-1,0]],
  [[1,0,0],[0,0,-1]], [[0,0,1],[0,-1,0]], [[-1,0,0],[0,-1,0]],
];
const faceletAt = new Map(); // "poskey,face" -> facelet index
for (let face=0;face<6;face++){
  const [r,d] = FACE_AXES[face], n = NORMAL[face];
  for (let row=0;row<3;row++) for (let col=0;col<3;col++){
    const p = [n[0]+r[0]*(col-1)+d[0]*(row-1), n[1]+r[1]*(col-1)+d[1]*(row-1), n[2]+r[2]*(col-1)+d[2]*(row-1)];
    faceletAt.set(key3(p)+','+face, face*9+row*3+col);
  }
}
const cornerColors = CDIR.map((ds)=>ds.map((f)=>FACES[f]).join(''));
const edgeColors = EDIR.map((ds)=>ds.map((f)=>FACES[f]).join(''));
function parseCube(s) {
  const cp=[], co=[], ep=[], eo=[];
  for (let i=0;i<8;i++){
    const cols = CDIR[i].map((f)=>s[faceletAt.get(key3(CPOS[i])+','+f)]);
    const id = cornerColors.findIndex((c)=>[...c].sort().join('')===[...cols].sort().join(''));
    cp[i]=id; co[i]=cols.findIndex((c)=>c==='U'||c==='D');
  }
  for (let i=0;i<12;i++){
    const cols = EDIR[i].map((f)=>s[faceletAt.get(key3(EPOS[i])+','+f)]);
    const id = edgeColors.findIndex((c)=>[...c].sort().join('')===[...cols].sort().join(''));
    ep[i]=id; eo[i]=cols[0]===edgeColors[id][0]?0:1;
  }
  return { cp, co, ep, eo };
}
function applyMove(st, m) {
  const mv = MOVES[m], cp=[], co=[], ep=[], eo=[];
  for (let to=0;to<8;to++){ const f=mv.cs[to]; cp[to]=st.cp[f]; co[to]=(st.co[f]+mv.cd[to])%3; }
  for (let to=0;to<12;to++){ const f=mv.es[to]; ep[to]=st.ep[f]; eo[to]=(st.eo[f]+mv.ed[to])&1; }
  return { cp, co, ep, eo };
}
const isSolved = (st)=>st.cp.every((v,i)=>v===i&&st.co[i]===0)&&st.ep.every((v,i)=>v===i&&st.eo[i]===0);

// ---- coordinates ----
const FACT=[1,1,2,6,24,120,720,5040,40320];
const BINOM=Array.from({length:13},()=>Array(6).fill(0));
for(let n=0;n<13;n++){ BINOM[n][0]=1; for(let k=1;k<6;k++) BINOM[n][k]=(BINOM[n-1]?.[k-1]||0)+(BINOM[n-1]?.[k]||0); }
const twistCoord=(co)=>{ let c=0; for(let i=6;i>=0;i--) c=c*3+co[i]; return c; };
const flipCoord=(eo)=>{ let c=0; for(let i=10;i>=0;i--) c=c*2+eo[i]; return c; };
function sliceCoord(ep){
  let rank=0, k=0;
  for(let i=0;i<12;i++) if(ep[i]>=8){ k++; rank+=BINOM[i][k]; }
  return 494-rank;
}
function permCoord(p){
  let c=0;
  for(let i=0;i<p.length;i++){ let s=0; for(let j=i+1;j<p.length;j++) if(p[j]<p[i]) s++; c+=s*FACT[p.length-1-i]; }
  return c;
}
function permDecode(c,n){
  const avail=Array.from({length:n},(_,i)=>i), p=[];
  for(let i=n-1;i>=0;i--){ const f=FACT[i], k=(c/f)|0; c%=f; p.push(avail.splice(k,1)[0]); }
  return p;
}

// ---- move tables ----
function buildMoveTables(){
  const twist=new Uint16Array(2187*18), flip=new Uint16Array(2048*18), slice=new Uint16Array(495*18);
  for(let c=0;c<2187;c++){
    const co=[]; let x=c,sum=0;
    for(let i=0;i<7;i++){ co[i]=x%3; sum+=co[i]; x=(x/3)|0; }
    co[7]=(3-sum%3)%3;
    for(let m=0;m<18;m++){ const mv=MOVES[m], nco=[]; for(let to=0;to<8;to++) nco[to]=(co[mv.cs[to]]+mv.cd[to])%3; twist[c*18+m]=twistCoord(nco); }
  }
  for(let c=0;c<2048;c++){
    const eo=[]; let sum=0;
    for(let i=0;i<11;i++){ eo[i]=(c>>i)&1; sum+=eo[i]; }
    eo[11]=sum&1;
    for(let m=0;m<18;m++){ const mv=MOVES[m], neo=[]; for(let to=0;to<12;to++) neo[to]=(eo[mv.es[to]]+mv.ed[to])&1; flip[c*18+m]=flipCoord(neo); }
  }
  for(let c=0;c<495;c++){
    let rank=494-c; const pos=[];
    for(let k=4;k>=1;k--){ let p=k-1; while(BINOM[p+1][k]<=rank) p++; pos[k-1]=p; rank-=BINOM[p][k]; }
    const ep=Array(12).fill(-1); let s=8,u=0;
    for(let i=0;i<12;i++) ep[i]=pos.includes(i)?s++:u++;
    for(let m=0;m<18;m++){ const mv=MOVES[m], nep=[]; for(let to=0;to<12;to++) nep[to]=ep[mv.es[to]]; slice[c*18+m]=sliceCoord(nep); }
  }
  const corner=new Uint16Array(40320*10), udEdge=new Uint16Array(40320*10), slicePerm=new Uint8Array(24*10);
  for(let c=0;c<40320;c++){
    const cp=permDecode(c,8);
    for(let s=0;s<10;s++){ const mv=MOVES[PHASE2[s]], n=[]; for(let to=0;to<8;to++) n[to]=cp[mv.cs[to]]; corner[c*10+s]=permCoord(n); }
    const ep=[...cp,8,9,10,11];
    for(let s=0;s<10;s++){ const mv=MOVES[PHASE2[s]], n=[]; for(let to=0;to<12;to++) n[to]=ep[mv.es[to]]; udEdge[c*10+s]=permCoord(n.slice(0,8)); }
  }
  for(let c=0;c<24;c++){
    const p=permDecode(c,4), ep=[0,1,2,3,4,5,6,7,...p.map((v)=>v+8)];
    for(let s=0;s<10;s++){ const mv=MOVES[PHASE2[s]], n=[]; for(let to=0;to<12;to++) n[to]=ep[mv.es[to]]; slicePerm[c*10+s]=permCoord(n.slice(8).map((v)=>v-8)); }
  }
  return { twist, flip, slice, corner, udEdge, slicePerm };
}

// ---- pruning tables (BFS from goal) ----
function pruneTable(sizeA, sizeB, moveA, moveB, slots){
  const dist=new Int8Array(sizeA*sizeB).fill(-1);
  const queue=new Int32Array(sizeA*sizeB);
  dist[0]=0; queue[0]=0;
  let head=0, tail=1;
  const stride = moveA.length/sizeA;
  while(head<tail){
    const cur=queue[head++], a=(cur/sizeB)|0, b=cur%sizeB, d=dist[cur]+1;
    for(let s=0;s<slots;s++){
      const m = s;
      const nxt = moveA[a*stride+m]*sizeB + moveB[b*stride+m];
      if(dist[nxt]<0){ dist[nxt]=d; queue[tail++]=nxt; }
    }
  }
  return dist;
}

const MT = buildMoveTables();
const PRUNE_TS = pruneTable(2187,495,MT.twist,MT.slice,18);
const PRUNE_FS = pruneTable(2048,495,MT.flip,MT.slice,18);
const PRUNE_CP = pruneTable(40320,24,MT.corner,MT.slicePerm,10);
const PRUNE_EP = pruneTable(40320,24,MT.udEdge,MT.slicePerm,10);

// ---- search ----
let nodes=0, nodeBudget=0, aborted=false;
const p1Path=[], p2Path=[];
let bestLen=99, bestMoves=null, startState=null;

let p2Best=99;
function phase2(corner, udEdge, sliceP, bound, prevFace){
  if(corner===0&&udEdge===0&&sliceP===0) return true;
  if(bound===0) return false;
  const h=Math.max(PRUNE_CP[corner*24+sliceP], PRUNE_EP[udEdge*24+sliceP]);
  if(h>bound) return false;
  if(++nodes>nodeBudget){ aborted=true; return false; }
  for(let s=0;s<10;s++){
    const m=PHASE2[s], face=(m/3)|0;
    if(face===prevFace) continue;
    if(prevFace>=0 && face%3===prevFace%3 && face<prevFace) continue;
    p2Path.push(m);
    if(phase2(MT.corner[corner*10+s], MT.udEdge[udEdge*10+s], MT.slicePerm[sliceP*10+s], bound-1, face)) return true;
    p2Path.pop();
    if(aborted) return false;
  }
  return false;
}
const cand1=new Int32Array(16*24);
function phase1(twist, flip, slice, depth, prevFace){
  const h=Math.max(PRUNE_TS[twist*495+slice], PRUNE_FS[flip*495+slice]);
  if(h>depth) return;
  if(depth===0){
    if(twist!==0||flip!==0||slice!==0) return;
    // Materialise corner/edge permutations after the phase-1 prefix.
    let cp=startState.cp, ep=startState.ep;
    for(const m of p1Path){
      const mv=MOVES[m], ncp=new Array(8), nep=new Array(12);
      for(let to=0;to<8;to++) ncp[to]=cp[mv.cs[to]];
      for(let to=0;to<12;to++) nep[to]=ep[mv.es[to]];
      cp=ncp; ep=nep;
    }
    const corner=permCoord(cp);
    let udEdge=0; for(let i=0;i<8;i++){ let s=0; for(let j=i+1;j<8;j++) if(ep[j]<ep[i]) s++; udEdge+=s*FACT[7-i]; }
    let sliceP=0; for(let i=8;i<12;i++){ let s=0; for(let j=i+1;j<12;j++) if(ep[j]<ep[i]) s++; sliceP+=s*FACT[11-i]; }
    const bound=bestLen-1-p1Path.length;
    if(bound<0) return;
    const h2=Math.max(PRUNE_CP[corner*24+sliceP], PRUNE_EP[udEdge*24+sliceP]);
    for(let b=h2;b<=bound && !aborted;b++){
      p2Path.length=0;
      if(phase2(corner,udEdge,sliceP,b,-1)){
        bestLen=p1Path.length+p2Path.length;
        bestMoves=[...p1Path,...p2Path];
        break;
      }
    }
    return;
  }
  if(++nodes>nodeBudget){ aborted=true; return; }
  const base=(14-depth)*24;
  let n=0;
  for(let m=0;m<18;m++){
    const face=(m/3)|0;
    if(face===prevFace) continue;
    if(prevFace>=0 && face%3===prevFace%3 && face<prevFace) continue;
    const nt=MT.twist[twist*18+m], nf=MT.flip[flip*18+m], ns=MT.slice[slice*18+m];
    const ch=Math.max(PRUNE_TS[nt*495+ns], PRUNE_FS[nf*495+ns]);
    if(ch>depth-1) continue;
    cand1[base+n++]=ch*100+m;
  }
  for(let i=1;i<n;i++){ const v=cand1[base+i]; let j=i-1; while(j>=0&&cand1[base+j]>v){ cand1[base+j+1]=cand1[base+j]; j--; } cand1[base+j+1]=v; }
  for(let i=0;i<n;i++){
    const m=cand1[base+i]%100;
    p1Path.push(m);
    phase1(MT.twist[twist*18+m], MT.flip[flip*18+m], MT.slice[slice*18+m], depth-1, (m/3)|0);
    p1Path.pop();
    if(aborted) return;
  }
}

function mergeMoves(moves){
  const out=[];
  for(const m of moves){
    const face=(m/3)|0, power=m%3+1;
    if(out.length && ((out[out.length-1]/3)|0)===face){
      const p=(out[out.length-1]%3+1+power)%4;
      out.pop();
      if(p) out.push(face*3+p-1);
    } else out.push(m);
  }
  return out;
}

// ---- cube transforms: inverse and axis conjugations ----
// The same cube seen with a different axis as U/D, or inverted, gives the
// two-phase search a genuinely different phase-1 landscape; solutions map
// back move by move. All variants share one best length, so later variants
// only search for something strictly shorter.
function invertState(st){
  const cp=[], co=[], ep=[], eo=[];
  for(let i=0;i<8;i++){ cp[st.cp[i]]=i; co[st.cp[i]]=(3-st.co[i])%3; }
  for(let i=0;i<12;i++){ ep[st.ep[i]]=i; eo[st.ep[i]]=st.eo[i]; }
  return { cp, co, ep, eo };
}
const ROTATIONS=[
  (v)=>[v[1],-v[0],v[2]],   // U->R->D->L, about the F axis
  (v)=>[v[0],-v[2],v[1]],   // U->F->D->B, about the R axis
];
function rotationState(rot){
  const build=(pos,dirs,index)=>{
    const cp=[], co=[];
    for(let from=0;from<pos.length;from++){
      const to=index.get(key3(rot(pos[from])));
      cp[to]=from;
      const prim=rot(NORMAL[dirs[from][0]]);
      co[to]=dirs[to].findIndex((f)=>NORMAL[f][0]===prim[0]&&NORMAL[f][1]===prim[1]&&NORMAL[f][2]===prim[2]);
    }
    return [cp,co];
  };
  const [cp,co]=build(CPOS,CDIR,cIndex);
  const [ep,eo]=build(EPOS,EDIR,eIndex);
  return { cp, co, ep, eo };
}
function composeState(a,b){ // apply a, then b
  const cp=[], co=[], ep=[], eo=[];
  for(let to=0;to<8;to++){ const f=b.cp[to]; cp[to]=a.cp[f]; co[to]=(a.co[f]+b.co[to])%3; }
  for(let to=0;to<12;to++){ const f=b.ep[to]; ep[to]=a.ep[f]; eo[to]=(a.eo[f]+b.eo[to])&1; }
  return { cp, co, ep, eo };
}
function conjugate(st, rot){
  const r=rotationState(rot), rInv=invertState(r);
  return composeState(composeState(rInv,st),r);
}
function rotatedFace(rot, face){
  const n=rot(NORMAL[face]);
  return NORMAL.findIndex((v)=>v[0]===n[0]&&v[1]===n[1]&&v[2]===n[2]);
}
// A solution move on the conjugated cube maps back through the inverse rotation.
function unrotatedFace(rot, face){
  for(let f=0;f<6;f++) if(rotatedFace(rot,f)===face) return f;
  return face;
}

function searchState(st, cap){
  startState=st; aborted=false; bestMoves=null;
  nodeBudget=cap;
  const twist=twistCoord(st.co), flip=flipCoord(st.eo), slice=sliceCoord(st.ep);
  const lb=Math.max(PRUNE_TS[twist*495+slice], PRUNE_FS[flip*495+slice]);
  for(let d1=lb; d1<=13 && !aborted; d1++){
    p1Path.length=0;
    phase1(twist,flip,slice,d1,-1);
  }
  return bestMoves;
}

function solveCube(st, budget){
  nodes=0;
  let best=null;
  bestLen=21;
  const variants=[{ st, map:(ms)=>ms }];
  for(const rot of ROTATIONS){
    variants.push({ st:conjugate(st,rot),
      map:(ms)=>ms.map((m)=>unrotatedFace(rot,(m/3)|0)*3+m%3) });
  }
  variants.push({ st:invertState(st),
    map:(ms)=>ms.slice().reverse().map((m)=>((m/3)|0)*3+(2-m%3)) });
  for(const rot of ROTATIONS){
    variants.push({ st:invertState(conjugate(st,rot)),
      map:(ms)=>ms.slice().reverse().map((m)=>unrotatedFace(rot,(m/3)|0)*3+(2-m%3)) });
  }
  const shares=[0.34,0.54,0.74,0.88,0.95,1.0];
  for(let i=0;i<variants.length;i++){
    const found=searchState(variants[i].st, Math.floor(budget*shares[i]));
    if(found){
      const mapped=mergeMoves(variants[i].map(found));
      let verify=st;
      for(const m of mapped) verify=applyMove(verify,m);
      if(isSolved(verify) && (!best || mapped.length<best.length)){
        best=mapped;
        bestLen=Math.min(bestLen, best.length);
      }
    }
  }
  if(!best){ // fallback: any solution at all
    bestLen=23;
    const found=searchState(st, nodes+budget);
    if(found) best=mergeMoves(found);
  }
  return best??[];
}

const moveName=(m)=>FACES[(m/3)|0]+['',"2","'"][m%3];
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const ids = readdirSync(I).sort();
const perCube = 5000000;
for (const id of ids) {
  const st = parseCube(readFileSync(join(I,id,'cube.txt'),'utf8').trim());
  const moves = solveCube(st, perCube);
  let check = st;
  for (const m of moves) check = applyMove(check,m);
  mkdirSync(join(O,id), { recursive:true });
  writeFileSync(join(O,id,'solution.txt'), (isSolved(check)?moves.map(moveName).join(' '):'')+'\n');
}
