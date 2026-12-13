function summarize(records,month){
 if(!/^\d{4}-\d{2}$/.test(month)||!Array.isArray(records))throw Error('Invalid input');
 const seen=new Set();let netJPY=0,wins=0,losses=0,closed=0;
 for(const r of records){if(r.status!=='closed'||r.mode!=='virtual'||typeof r.closedDate!=='string'||!r.closedDate.startsWith(month+'-'))continue;
 if(typeof r.id!=='string'||!r.id||seen.has(r.id)||!Number.isFinite(r.netJPY))throw Error('Invalid or duplicate closed trade');
 seen.add(r.id);closed++;netJPY+=r.netJPY;if(r.netJPY>0)wins++;if(r.netJPY<0)losses++;}
 return {closed,wins,losses,netJPY,winRate:closed?wins/closed:null,targetJPY:10000};
}
if(typeof module!=='undefined')module.exports={summarize};
