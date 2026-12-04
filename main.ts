import { readFileSync,readdirSync,mkdirSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
function parsePuzzle(text){
  const L=text.trim().split('\n');
  const [W,H]=L[0].split(' ').map(Number);
  const cl=s=>{s=s.trim();return s==='0'?[]:s.split(/\s+/).map(Number)};
  return {width:W,height:H,rows:L.slice(1,1+H).map(cl),cols:L.slice(1+H,1+H+W).map(cl)};
}
function solve(p,{B0=512,grow=1.5,maxIter=1e9}={}){
  const W=p.width,H=p.height,n=W*H;
  const lines=[],clues=[];
  for(let y=0;y<H;y++){const a=[];for(let x=0;x<W;x++)a.push(2*(y*W+x));lines.push(a);clues.push(p.rows[y]);}
  for(let x=0;x<W;x++){const a=[];for(let y=0;y<H;y++)a.push(2*(y*W+x)+1);lines.push(a);clues.push(p.cols[x]);}
  let maxK=0,maxL=0;for(const c of clues)if(c.length>maxK)maxK=c.length;for(const l of lines)if(l.length>maxL)maxL=l.length;
  const f=new Float64Array((maxK+2)*(maxL+2));
  const pf=new Float64Array(maxL+1);
  const i=new Uint8Array(2*n);
  let D=new Float64Array(2*n);
  let B=B0,t=1,it=0;
  let h=0;
  do{
    h=0;
    if(--t===0){t=B*=grow;D=D.map((_,j)=>Math.sin(j*t));}
    for(let C=0;C<lines.length;C++){
      const mem=lines[C],clue=clues[C],L=mem.length,k=clue.length,Wd=L+2;
      // pf[s] = sum -D for members[0..s-1] = -prefix D; cost filled = -D, empty=0
      pf[0]=0;for(let s=0;s<L;s++)pf[s+1]=pf[s]-D[mem[s]];
      // f[j][pos], cost of placing first j blocks in prefix pos (all empty cost0)
      for(let pos=0;pos<=L;pos++)f[pos]=0; // j=0 cost 0 all empty
      for(let j=0;j<k;j++){
        const len=clue[j],base=j*Wd,nb=(j+1)*Wd,last=j===k-1;
        for(let pos=0;pos<=L;pos++)f[nb+pos]=Infinity;
        for(let pos=0;pos<=L;pos++){
          const cur=f[base+pos];if(cur===Infinity)continue;
          if(pos+len<=L){
            let end=pos+len;
            // block cost pf[end]-pf[pos] = -sum D
            let c=pf[end]-pf[pos];
            if(!last){if(end>=L)continue;end++;} // gap empty cost 0
            const v=cur+c;if(v<f[nb+end])f[nb+end]=v;
          }
        }
        // skip empty before next block
        for(let pos=0;pos<L;pos++){const v=f[nb+pos];if(v<f[nb+pos+1])f[nb+pos+1]=v;}
      }
      // find best end; trailing empties cost 0
      const base=k*Wd;let best=f[base+L];
      // backtrace from end, removing trailing empties
      for(const v of mem)i[v]=0;
      let pos=L,j=k;
      while(j>0){
        // skip back over trailing empty cells for stage j
        while(pos>0&&Math.abs(f[j*Wd+pos]-f[j*Wd+pos-1])<1e-9)pos--;
        const len=clue[j-1],base=(j-1)*Wd,nb=j*Wd;let found=false;
        for(let s=0;s<=pos;s++){
          const cur=f[base+s];if(cur===Infinity)continue;
          let end=s+len,c=pf[end]-pf[s];
          if(j<k){if(end>=L)continue;end++;}
          if(end===pos&&Math.abs(cur+c-f[nb+pos])<1e-9){for(let q=s;q<s+len;q++)i[mem[q]]=1;pos=s;found=true;break;}
        }
        if(!found){return {grid:null,it,h,err:'backtrace'};}
        j--;
      }
      // dual update and disagreement
      for(const v of mem){
        const o=v^1;
        D[v]+=((i[o]<<1)-D[v]-D[o])/4;
        h|=i[v]^i[o];
      }
    }
    it++;
  }while(h&&it<maxIter);
  const g=new Uint8Array(n);
  for(let c=0;c<n;c++)g[c]=i[2*c]?1:2;
  return {grid:g,it,h};
}
const I=process.env.MAKEFUN_INPUT_DIR??'/input',O=process.env.MAKEFUN_OUTPUT_DIR??'/output';
const B0=Number(process.env.B0??512),grow=Number(process.env.GROW??1.5);
let maxit=0,totit=0;
const t0=performance.now();
for(const id of readdirSync(I).sort()){
  const p=parsePuzzle(readFileSync(join(I,id,'puzzle.txt'),'utf8'));
  const r=solve(p,{B0,grow});
  if(!r.grid||r.h)console.error('UNSOLVED',id,p.width,p.height,r.h,r.it,r.err);
  if(r.it>maxit)maxit=r.it;totit+=r.it;
  const lines=[];for(let y=0;y<p.height;y++){let s='';for(let x=0;x<p.width;x++)s+=r.grid&&r.grid[y*p.width+x]===1?'#':'.';lines.push(s);}
  mkdirSync(join(O,id),{recursive:true});writeFileSync(join(O,id,'solution.txt'),lines.join('\n')+'\n');
  if(process.env.V)console.error(id,p.width,p.height,'it',r.it,'h',r.h);
}
console.error('totalit',totit,'maxit',maxit,'ms',(performance.now()-t0).toFixed(0));
