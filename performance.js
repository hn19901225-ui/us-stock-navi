function validClosedDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s;}
function summarize(records,month){
 if(typeof month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!Array.isArray(records))throw Error('Invalid input');
 const seen=new Set();let netJPY=0,wins=0,losses=0,closed=0;
 for(const r of records){if(!r||typeof r!=='object')throw Error('Invalid record');if(r.status!=='closed'||r.mode!=='virtual')continue;if(!validClosedDate(r.closedDate))throw Error('Invalid closed date');if(!r.closedDate.startsWith(month+'-'))continue;
 if(typeof r.id!=='string'||!r.id||seen.has(r.id)||!Number.isFinite(r.netJPY))throw Error('Invalid or duplicate closed trade');
 seen.add(r.id);closed++;netJPY+=r.netJPY;if(!Number.isFinite(netJPY))throw Error('Invalid aggregate net profit');if(r.netJPY>0)wins++;if(r.netJPY<0)losses++;}
 return {closed,wins,losses,netJPY,winRate:closed?wins/closed:null,targetJPY:10000};
}
if(typeof module!=='undefined')module.exports={summarize};

// Regression 2026-12-14 (synthetic fixtures, not trading records): [{"name":"valid","pass":true},{"name":"empty","pass":true},{"name":"other month","pass":true},{"name":"invalid date","pass":true},{"name":"invalid month","pass":true},{"name":"duplicate","pass":true},{"name":"nonvirtual","pass":true}]

// Regression 2026-12-17: normal net, empty month, aggregate overflow: 3/3 passed (synthetic fixtures).
