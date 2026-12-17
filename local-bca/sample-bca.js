import curriculum from './bca2026.json'
import {createClient} from '@supabase/supabase-js'
if(!['localhost','127.0.0.1'].includes(location.hostname))throw Error('Local sample only')
const names={student:'Asha Demo',teacher:'Mira Demo',parent:'Parent of Asha',admin:'Campus Admin',super:'Platform Admin'}
const selection=location.pathname.split('/')[2]
if(location.pathname.startsWith('/preview/')){
 if(Object.hasOwn(names,selection))sessionStorage.setItem('sample-role',selection)
 else sessionStorage.removeItem('sample-role')
 history.replaceState(null,'/',Object.hasOwn(names,selection)?selection==='super'?'/super':'/dashboard':'/welcome')
}
let role=sessionStorage.getItem('sample-role')
const date=new Date(),now=date.toISOString(),day=n=>new Date(+date-n*86400000).toISOString().slice(0,10)
const common={college_id:'demo',department_id:'science',course_id:'bca',semester:5,section:'A',status:'active',created_at:now}
const students=['Asha','Neel','Tara','Jay','Riya','Sam','Kiran','Diya'].map((name,i)=>({...common,id:'s'+i,auth_user_id:i?'peer'+i:'student',name:name+' Demo',reg_no:'DEMO00'+(i+1),roll_number:i+1,section:i>5?'B':'A',password_changed:true,section_confirmed:true,admission_year:date.getFullYear()-1,gender:i%2?'Male':'Female',sgpa:[8.6,8,9,7,6.8,8.4,7.6,9.6][i],cgpa:[8.4,7.9,9.1,7.2,6.9,8.2,7.5,9.5][i],skills:['JavaScript','SQL'],achievements:[],badges:[]}))
const extra=['Anu','Ali','Anil','Reva'].map((n,i)=>({...students[i],id:'six'+i,auth_user_id:'demo-six-'+i,semester:6,name:n+' Demo',reg_no:'DEMO60'+(i+1),section:i<2?'A':'B',roll_number:i%2+1}))
students.push(...extra)
const foundation=['Computer Fundamentals','C Programming','Web Design','Data Structures'].map((name,i)=>({...common,name,semester:Math.floor(i/2)+1,id:'m'+i,code:['CF','CP','WD','DS'][i],credits:4}))
const subjects=[...foundation,...curriculum.map((paper,i)=>({...common,...paper,id:'m'+(4+i)}))]
const teacherIndex=[0,0,1,1,2,2,0,2,0,0,1,1,2,0,2]
const sampleSubject=(sem,i)=>'m'+((sem===6?12:4)+2*i)
const teachers=['Mira','Dev','Sana'].map((n,i)=>({...common,id:'t'+i,auth_user_id:i?'t'+i:'teacher',username:i?'staff'+i:'faculty',emp_id:'EMP00'+(i+1),name:n+' Demo',email:'faculty'+i+'@example.invalid',password_changed:true,assigned_sections:['A','B'],assigned_semesters:[5,6],assigned_subjects:curriculum.filter((p,j)=>teacherIndex[j]===i).map(p=>p.code)}))
const records={
colleges:[{id:'demo',name:'Orbit Demo College',code:'ODC',short_name:'Orbit Demo',status:'active',city:'Sample campus',created_at:now}],
departments:[{...common,id:'science',name:'Computer Science',code:'CS'}],
courses:[{...common,id:'bca',name:'Computer Applications',code:'BCA'}],
sections:[1,2,3,4,5,6].flatMap(semester=>['A','B'].map(section=>({...common,id:semester+section,section,semester}))),
students,teachers,subjects,
results:students.flatMap(s=>[1,2].map(semester=>({...common,id:s.id+semester,student_id:s.id,semester,sgpa:semester===2?s.sgpa:+(2*s.cgpa-s.sgpa).toFixed(2),cgpa:semester===2?s.cgpa:+(2*s.cgpa-s.sgpa).toFixed(2)}))),
marks:students.flatMap((s,i)=>subjects.slice(0,4).flatMap((m,j)=>['internal','external'].map((kind,k)=>({...common,id:s.id+m.id+k,student_id:s.id,subject_id:m.id,semester:m.semester,kind,score:k?54+(j*7+i*3)%24:16+(j+i)%5,max_score:k?80:20})))),
attendance:students.flatMap((s,i)=>Array.from({length:36},(_,j)=>({...common,id:s.id+'a'+j,student_id:s.id,semester:s.semester,subject_id:sampleSubject(s.semester,j%3),taken_on:day(1+Math.floor(j/3)),status:(j+i)%(i===3||i===5?3:7+i)===0?'absent':'present'}))),
timetable:['5A','5B'].flatMap(section_id=>Array.from({length:21},(_,i)=>({...common,id:section_id+i,section_id,day_of_week:Math.floor(i/3),start_time:(section_id==='5A'?['09:00','11:00','14:00']:['10:00','12:00','15:00'])[i%3],end_time:(section_id==='5A'?['10:00','12:00','15:00']:['11:00','13:00','16:00'])[i%3],slot_type:'Lecture',room:'Lab '+(1+i%3),subject_id:sampleSubject(5,i%3),teacher_id:'t'+i%3}))),
notices:['Project showcase','Library workshop'].map((title,i)=>({...common,id:'n'+i,title,body:i?'Explore the digital library in Lab 2 on Friday.':'Bring your prototype to the seminar hall at 10 am on Thursday.',admin_post:i===0,created_by:i?'teacher':'admin',created_by_name:i?'Mira Demo':'Campus Admin',target_scope:'college',target_ref:null,expires_at:null})),
study_materials:curriculum.map((p,i)=>({...common,semester:p.semester,id:'syllabus'+i,kind:'note',subject_id:'m'+(i+4),uploaded_by:'t'+teacherIndex[i],title:p.name,body:'BCA 2026–27 · '+p.code+' · '+p.credits+' credits · IA '+p.ia+' · SEE '+p.see+' · Open BCA curriculum for the full syllabus.'})),
leave_applications:[{...common,id:'l1',student_id:'s0',subject:'Intercollege event',leave_type:'personal',reason:'Participating in the coding festival.',from_date:day(-3),to_date:day(-3),status:'pending'}],
notifications:[{...common,id:'notify',title:'Sample timetable posted',body:'Check your classes for this week.',type:'notice',is_read:false,link:'/timetable'}]}
const chosen=role==='student'?(students.find(s=>s.id===sessionStorage.getItem('demo-student'))||students[0]):undefined
const uid=chosen?.auth_user_id||role
if(chosen)names.student=chosen.name
records.class_resources=[]
records.teaching_log=[]
records.colleges.push({...records.colleges[0],id:'demo2',name:'Second Demo College',code:'SECOND',short_name:'Second'})
const dbKey='bca-2026-demo:'+role+(chosen&&chosen.id!=='s0'?':'+chosen.id:'')
const db={...records,...JSON.parse(sessionStorage.getItem(dbKey)||'{}')}
const email={student:'demo001@demo.student.local',teacher:'faculty@demo.teacher.local',parent:'parent-demo001@demo.parent.local',admin:'admin@example.invalid',super:'super@example.invalid'}
const user=()=>role?{id:uid,email:email[role],app_metadata:{},user_metadata:{},aud:'authenticated'}:null
const listeners=new Set()
const session=()=>role?{user:user(),access_token:'demo-local',expires_in:3600}:null
const response=(obj,status=200,total=1)=>new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json','content-range':'0-'+Math.max(0,total-1)+'/'+total}})
async function local(input,options={}){
 const req=new Request(input,options),url=new URL(req.url),q=url.searchParams
 if(url.pathname.startsWith('/storage/v1/object/')){
 const path=url.pathname.split('class-files/')[1]
 if(req.method==='POST'&&path){
 const b=req.headers.get('content-type')?.includes('multipart/form-data')?[...(await req.formData()).values()].find(v=>v instanceof Blob):await req.blob()
 const str=await new Promise(resolve=>{const rd=new FileReader();rd.onload=()=>resolve(rd.result);rd.readAsDataURL(b)})
 sessionStorage.setItem('attachment:'+dbKey+path,str)
 return response({Key:path})
 }
 if(req.method==='GET'&&path){
 const data=sessionStorage.getItem('attachment:'+dbKey+path)
 if(!data)return response({message:'Missing'},404)
 return new Response(Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0)))
 }
 if(req.method==='DELETE'){for(const k of (await req.json()).prefixes)sessionStorage.removeItem('attachment:'+dbKey+k);return response([])}
 }
 if(url.pathname.endsWith('/rpc/upload_timetable')&&role==='admin'){
 const {p_course_id,p_rows,p_replace}=await req.json()
 const slots=[]
 for(const r of p_rows){
 const section=db.sections.find(s=>s.course_id===p_course_id&&s.semester===r.semester&&s.section===r.section)
 const teacher=db.teachers.find(t=>t.username===r.teacher||t.emp_id===r.teacher)
 const subject=db.subjects.find(t=>t.code===r.subject_code)
 if(!section||!teacher||!subject)return response({message:'Check the class, subject code and teacher username in the demo.'},400)
 slots.push({...r,id:crypto.randomUUID(),college_id:'demo',section_id:section.id,teacher_id:teacher.id,subject_id:subject.id})
 }
 if(p_replace)db.timetable=db.timetable.filter(t=>!slots.some(s=>s.section_id===t.section_id))
 db.timetable.push(...slots);sessionStorage.setItem(dbKey,JSON.stringify(db));return response({inserted:slots.length,skipped:0})
 }
 if(!url.pathname.startsWith('/rest/v1/')||url.pathname.includes('/rpc/'))return response({message:'Unavailable in local preview'},400)
 const table=url.pathname.split('/').pop()
 if(!Object.hasOwn(db,table))db[table]=[]
 const list=db[table]
 let rows=list
 if(table==='profiles')rows=role?[{...common,id:uid,role,full_name:names[role],college_id:role==='super'?null:'demo'}]:[]
 if(table==='v_students_public')rows=db.students
 if(table==='v_student_attendance')rows=db.students.map(s=>{
 const a=db.attendance.filter(r=>r.student_id===s.id),present=a.filter(x=>x.status==='present').length
 return {...s,student_id:s.id,total:a.length,present,pct:a.length?Math.round(1000*present/a.length)/10:0}
 })
 if(table==='v_college_summary')rows=db.colleges.map(c=>({college_id:c.id,college_name:c.name,college_code:c.code,status:c.status,...Object.fromEntries(['student','teacher','department','course'].map(t=>[t+'_count',db[t+'s'].filter(r=>r.college_id===c.id).length]))}))
 rows=rows.filter(r=>[...q].every(([key,v])=>{
 let a=String(r[key]??'null'),i=v.indexOf('.'),op=v.slice(0,i),b=v.slice(i+1)
 switch(op){case 'eq':case 'is':return a===b;case 'neq':return a!==b;case 'ilike':return a.toLowerCase().includes(b.replaceAll('%','').toLowerCase());case 'in':return b.slice(1,-1).split(',').includes(a);case 'gte':return a>=b;case 'lte':return a<=b;default:return true}
 }))
 if(['POST','PATCH','DELETE'].includes(req.method)){
 if(!role)return response({message:'Select a preview account'},401)
 if(req.method==='DELETE')db[table]=list.filter(r=>!rows.includes(r))
 else{
 const body=await req.json()
 if(req.method==='PATCH')rows.forEach(r=>Object.assign(r,body))
 else rows=[body].flat().map(item=>{
 const keys=q.get('on_conflict')?.split(',')
 const prior=keys&&list.find(r=>keys.every(k=>r[k]===item[k]))
 if(prior)return req.headers.get('prefer')?.includes('ignore-duplicates')?prior:Object.assign(prior,item)
 const entry={id:crypto.randomUUID(),created_at:new Date().toISOString(),status:table==='leave_applications'?'pending':'active',...item}
 if(table==='notices')entry.admin_post=role==='admin'
 list.push(entry);return entry
 })
 }
 sessionStorage.setItem(dbKey,JSON.stringify(db))
 }
 const sort=q.get('order')?.split(',')||[]
 for(const part of sort.reverse()){const [key,dir]=part.split('.');rows.sort((a,b)=>String(a[key]).localeCompare(String(b[key]))*(dir==='desc'?-1:1))}
 const total=rows.length
 rows=rows.slice(Number(q.get("offset")||0),Number(q.get("offset")||0)+Number(q.get("limit")||total)).map(r=>({...r,subject:db.subjects.find(s=>s.id===r.subject_id)||r.subject,teacher:db.teachers.find(t=>t.id===(r.teacher_id||r.uploaded_by)),student:db.students.find(s=>s.id===r.student_id)}))
 return response(req.headers.get('accept')?.includes('object+json')?rows[0]??null:rows,200,total)
}
export const HAS_SUPABASE=true
export const supabase=createClient(location.origin,'sample-only',{global:{fetch:local},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
Object.assign(supabase.auth,{
 getSession:async()=>({data:{session:session()}}),
 getUser:async()=>({data:{user:user()}}),
 onAuthStateChange(fn){listeners.add(fn);queueMicrotask(()=>{if(listeners.has(fn))fn('INITIAL_SESSION',session())});return {data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}}},
 signOut:async()=>{sessionStorage.removeItem('sample-role');role=null;listeners.forEach(fn=>fn('SIGNED_OUT',null));return {error:null}},
 signInWithPassword:async({email:address,password})=>{
 const key=Object.keys(email).find(k=>email[k]===address.toLowerCase())
 if(!key||password!=='Orbit123')return {error:{message:'Use the sample login'}}
 location.replace('/preview/'+key);return new Promise(()=>{})
 },
 updateUser:async()=>({error:{message:'Password changes are disabled in preview.'}})
})
supabase.channel=()=>({on(){return this},subscribe(){return this},send(){return Promise.resolve('ok')}})
supabase.removeChannel=async()=>'ok'
const tools=document.createElement('div')
tools.style.cssText='position:relative;z-index:120;background:#172c57;color:white;display:flex;align-items:center;justify-content:center;gap:12px;font:600 13px system-ui;padding:6px 8px'
tools.innerHTML='<span>Demo · Local</span><select aria-label="Switch preview role" style="font:inherit;color:white;background:#203d79;border:1px solid #718bc2;border-radius:12px;padding:7px"><option value="home">Choose portal</option>'+Object.keys(names).map(k=>'<option value="'+k+'">'+({admin:'College Admin',super:'Super Admin'}[k]||k[0].toUpperCase()+k.slice(1))+'</option>').join('')+'</select><button style="font:inherit;color:white;padding:6px">Reset</button>'
if(chosen){
 const picker=document.createElement('select')
 picker.setAttribute('aria-label','Preview student')
 picker.style.cssText=tools.querySelector('select').style.cssText
 for(const s of students)picker.add(new Option(s.name.split(' ')[0]+' · Sem '+s.semester,s.id))
 picker.value=chosen.id
 picker.onchange=()=>{sessionStorage.setItem('demo-student',picker.value);location.assign('/preview/student')}
 tools.style.flexWrap='wrap'
 tools.appendChild(picker)
}
document.body.prepend(tools)
const select=tools.querySelector('select')
select.value=role||'home'
select.onchange=()=>location.assign('/preview/'+select.value)
tools.querySelector('button').onclick=()=>{if(confirm('Reset all sample changes in this tab?')){sessionStorage.clear();location.replace('/preview/home')}}
document.addEventListener('click',e=>{const link=e.target.closest('a[href^="/login/"]');if(link){e.preventDefault();e.stopPropagation();location.assign('/preview/'+link.pathname.split('/').pop())}},true)

