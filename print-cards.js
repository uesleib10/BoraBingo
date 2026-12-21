/* Printable 75-ball cards. No card tracking or winner detection. */
(function(root){
 'use strict';
 const MAX_BATCH=500,MAX_TOTAL=10000;
 const emptyLedger=()=>({keys:[],total:0,lastBatch:[]});
 function validCard(grid){
   return Array.isArray(grid)&&grid.length===25&&grid[12]===0&&new Set(grid).size===25&&Array.from(grid).every((n,i)=>i===12?n===0:Number.isInteger(n)&&n>=(i%5)*15+1&&n<=(i%5)*15+15);
 }
 function signature(grid){
   if(!validCard(grid))throw new Error('Cartela inválida.');
   return grid.filter(Boolean).sort((a,b)=>a-b).join('.');
 }
 function validKey(key){
   if(typeof key!=='string')return false;
   const values=key.split('.').map(Number);
   return values.length===24&&values.every((n,i)=>Number.isInteger(n)&&n>=1&&n<=75&&(i===0||n>values[i-1]))&&[5,5,4,5,5].every((count,c)=>values.filter(n=>Math.floor((n-1)/15)===c).length===count)&&values.join('.')===key;
 }
 function validLedger(ledger){
   if(!ledger||!Array.isArray(ledger.keys)||!Number.isInteger(ledger.total)||ledger.total<0||ledger.total>MAX_TOTAL||ledger.keys.length!==ledger.total||new Set(ledger.keys).size!==ledger.total||!Array.from(ledger.keys).every(validKey)||!Array.isArray(ledger.lastBatch)||ledger.lastBatch.length>MAX_BATCH||ledger.lastBatch.length>ledger.total)return false;
   if((ledger.total===0)!==(ledger.lastBatch.length===0))return false;
   return Array.from(ledger.lastBatch).every((card,i)=>card&&Number.isInteger(card.id)&&card.id===ledger.total-ledger.lastBatch.length+i+1&&validCard(card.grid)&&signature(card.grid)===ledger.keys[ledger.total-ledger.lastBatch.length+i]);
 }
 function createCard(randomIndex){
   const columns=Array.from({length:5},(_,c)=>{
     const pool=Array.from({length:15},(_,i)=>c*15+i+1),chosen=[];
     for(let i=0;i<(c===2?4:5);i++){
       const index=randomIndex(pool.length);
       if(!Number.isInteger(index)||index<0||index>=pool.length)throw new Error('Fonte aleatória inválida.');
       chosen.push(pool.splice(index,1)[0]);
     }
     return chosen;
   });
   return Array.from({length:25},(_,i)=>{
     const row=Math.floor(i/5),col=i%5;
     return i===12?0:columns[col][col===2&&row>2?row-1:row];
   });
 }
 function createBatch(quantity,ledger,randomIndex){
   if(!Number.isInteger(quantity)||quantity<1||quantity>MAX_BATCH)throw new Error(`Informe de 1 a ${MAX_BATCH} cartelas por lote.`);
   if(!validLedger(ledger))throw new Error('Registro de cartelas inválido. Inicie uma nova partida.');
   if(ledger.total+quantity>MAX_TOTAL)throw new Error(`Limite de ${MAX_TOTAL.toLocaleString('pt-BR')} cartelas por partida atingido.`);
   const known=new Set(ledger.keys),cards=[],newKeys=[];
   let attempts=0;
   while(cards.length<quantity){
     if(++attempts>quantity*100+100)throw new Error('Não foi possível obter novas combinações. Tente novamente.');
     const grid=createCard(randomIndex),key=signature(grid);
     if(known.has(key))continue;
     known.add(key);newKeys.push(key);cards.push({id:ledger.total+cards.length+1,grid});
   }
   return {cards,ledger:{keys:ledger.keys.concat(newKeys),total:ledger.total+quantity,lastBatch:cards}};
 }
 function pdfFilename(cards){return `bingo-cartelas-${String(cards[0].id).padStart(5,'0')}-${String(cards.at(-1).id).padStart(5,'0')}.pdf`;}
 function createPdf(cards,JsPDF=root.jspdf?.jsPDF,art=root.BingoPrintArt){
   if(!Array.isArray(cards)||!cards.length||cards.length>MAX_BATCH||Array.from(cards).some(card=>!card||!Number.isInteger(card.id)||card.id<1||card.id>MAX_TOTAL||!validCard(card.grid))||new Set(cards.map(card=>card.id)).size!==cards.length||new Set(cards.map(card=>signature(card.grid))).size!==cards.length)throw new Error('Lote de cartelas inválido.');
   if(!JsPDF||!art?.path)throw new Error('Recurso de PDF indisponível. Recarregue o site.');
   const doc=new JsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true,putOnlyUsedFonts:true});
   doc.setProperties({title:'Cartelas de bingo - 75 bolas',subject:'Cartelas para imprimir em A4, quatro por folha',creator:'Bingo - gerador local'});
   const cw=92,ch=135.5,cell=13.8,gap=1.8,gridWidth=cell*5+gap*4;
   const text=(value,x,y,size=8,font='normal')=>{doc.setFont('helvetica',font);doc.setFontSize(size);doc.text(String(value),x,y,{align:'center'});};
   const vector=(ops,x,y,scale)=>ops.map(op=>({op:op.op,c:op.c.map((value,i)=>(i%2===0?x:y)+value*scale)}));
   const clover=(cx,cy)=>{
     doc.setFillColor(30);doc.setDrawColor(30);
     for(const [dx,dy] of [[-2.2,-2.2],[2.2,-2.2],[-2.2,2.2],[2.2,2.2]])doc.circle(cx+dx,cy+dy,2.75,'F');
     doc.circle(cx,cy,.9,'F');
     doc.path([{op:'m',c:[cx,cy+1]},{op:'c',c:[cx-.5,cy+3,cx+.1,cy+5,cx+2,cy+5.7]}]).setLineWidth(.75).stroke();
   };
   cards.forEach((card,index)=>{
     if(index>0&&index%4===0)doc.addPage('a4','portrait');
     const slot=index%4,x=10+(slot%2)*98,y=10+Math.floor(slot/2)*141.5;
     doc.setDrawColor(215);doc.setLineWidth(.2);doc.roundedRect(x,y,cw,ch,1.2,1.2,'S');
     const logoWidth=69,scale=logoWidth/art.width,logoX=x+(cw-logoWidth)/2,logoY=y+7;
     doc.setFillColor(28);doc.path(vector(art.path,logoX,logoY,scale)).fill();
     // Small hand-drawn rays echo the supplied black-and-white reference.
     doc.setDrawColor(128);doc.setLineWidth(1.15);doc.setLineCap(1);
     [[55,6,55.3,2.8],[61,7.2,62.4,4],[66,10,68.5,7.5]].forEach(([a,b,c,d])=>doc.line(x+a,y+b,x+c,y+d));
     doc.setLineCap(0);
     const gx=x+(cw-gridWidth)/2,gy=y+45;
     doc.setTextColor(32);
     ['B','I','N','G','O'].forEach((letter,c)=>text(letter,gx+c*(cell+gap)+cell/2,gy-3.1,13,'bold'));
     card.grid.forEach((n,i)=>{
       const row=Math.floor(i/5),col=i%5,cx=gx+col*(cell+gap),cy=gy+row*(cell+gap);
       if(i===12){clover(cx+cell/2,cy+cell/2-.6);return;}
       doc.setDrawColor(130);doc.setLineWidth(.42);doc.roundedRect(cx,cy,cell,cell,2,2,'S');
       text(String(n).padStart(2,'0'),cx+cell/2,cy+cell/2+2.4,19,'bold');
     });
     doc.setTextColor(100);text(`CARTELA ${String(card.id).padStart(5,'0')}`,x+cw/2,y+129.3,6.8);
     doc.setFillColor(33);doc.rect(x+.2,y+132.5,cw-.4,2.8,'F');
   });
   // Fine cut guides stay outside the card artwork.
   for(let page=1;page<=doc.getNumberOfPages();page++){
     doc.setPage(page);doc.setDrawColor(195);doc.setLineWidth(.15);doc.setLineDashPattern([1,1.6],0);
     doc.line(105,8,105,289);doc.line(8,148.5,202,148.5);doc.setLineDashPattern([],0);
   }
   return new Uint8Array(doc.output('arraybuffer'));
 }
 const api={MAX_BATCH,MAX_TOTAL,emptyLedger,validCard,signature,validLedger,createCard,createBatch,pdfFilename,createPdf};
 if(typeof module!=='undefined')module.exports=api;else root.BingoPrint=api;
})(globalThis);
