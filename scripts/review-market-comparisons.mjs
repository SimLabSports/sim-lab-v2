import fs from 'node:fs';
const records=['market-comparison-reviews.json','market-comparison-family-reviews.json'].flatMap(name=>JSON.parse(fs.readFileSync(new URL('../data/'+name,import.meta.url),'utf8')).map(r=>({...r,sport:r.sport??'family:'+r.family}))),now=Date.now();
const reviews=records.map(r=>({book:r.book,sport:r.sport,market:r.market,source:r.sourceUrl,expiresAt:r.expiresAt,status:Date.parse(r.expiresAt)<=now?'EXPIRED':Date.parse(r.expiresAt)-now<=48*3600000?'EXPIRING':'VERIFIED'}));
console.log(JSON.stringify({checkedAt:new Date().toISOString(),renewalsPerformed:0,attention:reviews.filter(r=>r.status!=='VERIFIED'),reviews},null,2));
if(reviews.some(r=>r.status!=='VERIFIED'))process.exitCode=2;
