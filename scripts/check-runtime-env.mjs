import {loadLocalRuntimeEnv,usableValue} from './local-runtime-env.mjs';
loadLocalRuntimeEnv();
const keys=['ODDS_API_KEY','BETTINGPROS_API_KEY','BALLDONTLIE_API_KEY','SPORTSAPIPRO_API_KEY','OPENAI_API_KEY','OPENAI_MODEL','DATABASE_URL','SIMLAB_ADMIN_TOKEN'];
console.log(JSON.stringify({valuesPrinted:false,variables:keys.map(name=>({name,available:usableValue(process.env[name])}))},null,2));
