import {readdir,readFile} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
export const sensitive = ["SANITY_API_TOKEN","MATHPIX_APP_KEY","MATHPIX_APP_ID", "SANITY_BUILD_READ_TOKEN"];
export function publicEnv(env) {
  const copy = {...env};
  for (const name of sensitive) delete copy[name];
  return copy;
}
export async function verify(dir,env) {
  const values = sensitive.map(k=>env[k]).filter(Boolean);
  for (const entry of await readdir(dir,{withFileTypes:true})) {
    const path = join(dir,entry.name);
    if (entry.isSymbolicLink() || /^(\.env($|\.)|\.paper-baobab-backups$|.*\.(pem|key)$)/i.test(entry.name))
      throw Error("Unexpected deployment entry: "+path);
    if (entry.isDirectory()) await verify(path,env);
    else if (/\.(js|mjs|cjs|html?|json|map|css|txt|xml|svg|webmanifest)$/i.test(path)) {
      const body = await readFile(path,"utf8");
      if (values.some(v=>body.includes(v)) || /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|SANITY_API_TOKEN|MATHPIX_APP_KEY|SANITY_BUILD_READ_TOKEN/.test(body))
        throw Error("Possible private material in "+path+". Inspect locally before deployment.");
    }
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const {existsSync} = await import("node:fs");
  if (existsSync(".env")) process.loadEnvFile(".env");
  await verify("dist",process.env);
}
