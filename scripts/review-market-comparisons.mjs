import fs from 'node:fs';
const records=JSON.parse(fs.readFileSync(new URL('../data/market-comparison-reviews.json',import.meta.url),'utf8')),now=Date.now();
const reviews=records.map(r=>({book:r.book,sport:r.sport,market:r.market,source:r.sourceUrl,expiresAt:r.expiresAt,status:Date.parse(r.expiresAt)<=now?'EXPIRED':Date.parse(r.expiresAt)-now<=48*3600000?'EXPIRING':'VERIFIED'}));
console.log(JSON.stringify({checkedAt:new Date().toISOString(),renewalsPerformed:0,attention:reviews.filter(r=>r.status!=='VERIFIED'),reviews},null,2));
if(reviews.some(r=>r.status!=='VERIFIED'))process.exitCode=2;
