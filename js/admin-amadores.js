import {mountAmateurAdmin} from './amateur-admin.mjs?v=20261227-liquipedia-v1';
import {careerAdmin} from './career-client.mjs?v=20261018-career-chronology-v2';
import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/10.11.0/firebase-app.js';
import {getAuth,onAuthStateChanged,setPersistence,browserLocalPersistence,signInWithEmailAndPassword,signOut} from 'https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js';
const app=getApps().find(a=>a.name==='[DEFAULT]')||initializeApp(window.CFF_CONFIG.firebase),auth=getAuth(app),ADMIN='admin@centralfreefire.com.br',$=s=>document.querySelector(s);
let cleanup,sequence=0;
$('#amadores-login-form').addEventListener('submit',async event=>{
 event.preventDefault();const button=event.currentTarget.querySelector('button');button.disabled=true;$('#amadores-login-message').textContent='';
 try{await signInWithEmailAndPassword(auth,ADMIN,$('#amadores-password').value);$('#amadores-password').value='';}
 catch{$('#amadores-login-message').textContent='Não foi possível entrar. Confira a senha.';}
 finally{button.disabled=false;}
});
$('#amadores-logout').addEventListener('click',()=>signOut(auth));
setPersistence(auth,browserLocalPersistence).then(()=>onAuthStateChanged(auth,user=>{
 sequence++;cleanup?.();cleanup=null;const allowed=user?.email===ADMIN,request=sequence;
 $('#amadores-login').hidden=allowed;$('#amadores-dashboard').hidden=!allowed;$('#amadores-logout').hidden=!allowed;
 if(allowed)cleanup=mountAmateurAdmin({root:$('#amadores-dashboard'),call:(operation,body)=>careerAdmin(auth,operation,body),valid:()=>sequence===request&&auth.currentUser?.email===ADMIN});
})).catch(()=>{$('#amadores-login-message').textContent='Não foi possível preparar o acesso. Atualize a página.';});
