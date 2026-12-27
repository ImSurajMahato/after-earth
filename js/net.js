/* accounts + save API client */
const TOKEN_KEY='ae_token';
let token=localStorage.getItem(TOKEN_KEY)||'';

async function req(path,method='GET',body=null,auth=false){
  const headers={'Content-Type':'application/json'};
  if(auth&&token)headers['Authorization']='Bearer '+token;
  const r=await fetch('/api/'+path,{method,headers,body:body?JSON.stringify(body):undefined});
  let j=null;try{j=await r.json();}catch(e){}
  if(!r.ok)throw new Error((j&&j.error)||('HTTP '+r.status));
  return j;
}

export const api={
  get user(){return localStorage.getItem('ae_user')||'';},
  set user(v){localStorage.setItem('ae_user',v);},
  get loggedIn(){return !!token;},
  logout(){token='';localStorage.removeItem(TOKEN_KEY);localStorage.removeItem('ae_user');},
  async register(u,p){const j=await req('register','POST',{u,p});token=j.token;localStorage.setItem(TOKEN_KEY,token);this.user=u;return j;},
  async login(u,p){const j=await req('login','POST',{u,p});token=j.token;localStorage.setItem(TOKEN_KEY,token);this.user=u;return j;},
  async me(){return req('me','GET',null,true);},
  async save(data){return req('save','POST',{d:data},true);},
  async leaderboard(){const j=await fetch('/api/leaderboard').then(r=>r.json());return j.rows||[];}
};
