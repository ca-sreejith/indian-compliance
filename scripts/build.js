import {cp, rm} from 'node:fs/promises';
const dist = new URL('../dist/',import.meta.url);
await rm(dist,{recursive:true,force:true});
await cp(new URL('../site/',import.meta.url),dist,{recursive:true});
console.log('Built static Pages artifact in dist/');
