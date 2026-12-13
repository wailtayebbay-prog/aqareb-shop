const express=require('express'),Database=require('better-sqlite3'),crypto=require('crypto'),fs=require('fs'),path=require('path');
const PASS=process.env.ADMIN_PASSWORD,SECRET=process.env.SESSION_SECRET||crypto.randomBytes(32).toString('hex'),LOW=Number(process.env.LOW_STOCK||3);
if(!PASS||PASS.length<8){console.error('اضبط ADMIN_PASSWORD (8 أحرف على الأقل)');process.exit(1)}
const DATA=process.env.DATA_DIR||path.join(__dirname,'data'),UP=path.join(DATA,'uploads');
fs.mkdirSync(UP,{recursive:true});
const db=new Database(path.join(DATA,'shop.db'));db.pragma('journal_mode=WAL');
db.exec(`create table if not exists products(id integer primary key autoincrement,name text not null,description text default '',price integer not null,cost integer not null default 0,stock integer not null default 0,image text default '',created text default CURRENT_TIMESTAMP);
create table if not exists orders(id integer primary key autoincrement,product_id integer,product_name text,qty integer,unit_price integer,unit_cost integer,name text,phone text,address text,wilaya text,status text default 'new',created text default CURRENT_TIMESTAMP);`);
const app=express();app.use(express.json({limit:'8mb'}));
app.use('/uploads',express.static(UP,{maxAge:'7d'}));
const sign=v=>v+'.'+crypto.createHmac('sha256',SECRET).update(v).digest('hex');
const cookie=(req,k)=>((req.headers.cookie||'').split(/;\s*/).find(c=>c.startsWith(k+'='))||'').slice(k.length+1);
function authed(req){const t=cookie(req,'adm'),[e]=t.split('.');return t&&sign(e)===t&&Number(e)>Date.now()}
const need=(q,s,n)=>authed(q)?n():s.status(401).json({error:'غير مصرح'});
const fails={};
app.post('/api/login',(q,s)=>{const ip=q.ip,f=fails[ip]||{n:0,t:Date.now()};if(Date.now()-f.t>9e5){f.n=0;f.t=Date.now()}
 if(f.n>=5)return s.status(429).json({error:'محاولات كثيرة، حاول بعد 15 دقيقة'});
 const a=Buffer.from(String(q.body.password||'')),b=Buffer.from(PASS);
 if(a.length!==b.length||!crypto.timingSafeEqual(a,b)){f.n++;fails[ip]=f;return s.status(401).json({error:'كلمة المرور غير صحيحة'})}
 delete fails[ip];s.setHeader('Set-Cookie',`adm=${sign(String(Date.now()+864e5))}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${q.secure?'; Secure':''}`);s.json({ok:1})});
app.post('/api/logout',(q,s)=>{s.setHeader('Set-Cookie','adm=; Path=/; Max-Age=0');s.json({ok:1})});
// الزبائن
app.get('/api/products',(q,s)=>s.json(db.prepare('select id,name,description,price,stock,image from products order by id desc').all()));
const clean=(v,n)=>String(v||'').trim().slice(0,n);
const place=db.transaction((p,o)=>{const r=db.prepare('select * from products where id=?').get(p);
 if(!r)throw new Error('الساعة غير موجودة');if(r.stock<o.qty)throw new Error('الكمية المطلوبة غير متوفرة. المتوفر: '+r.stock);
 db.prepare('update products set stock=stock-? where id=?').run(o.qty,p);
 return db.prepare('insert into orders(product_id,product_name,qty,unit_price,unit_cost,name,phone,address,wilaya) values(?,?,?,?,?,?,?,?,?)').run(p,r.name,o.qty,r.price,r.cost,o.name,o.phone,o.address,o.wilaya).lastInsertRowid});
app.post('/api/orders',(q,s)=>{const b=q.body,o={qty:parseInt(b.qty),name:clean(b.name,80),phone:clean(b.phone,20),address:clean(b.address,200),wilaya:clean(b.wilaya,40)};
 if(!(o.qty>=1&&o.qty<=20)||!o.name||o.phone.replace(/\D/g,'').length<9||!o.address||!o.wilaya)return s.status(400).json({error:'تحقق من بيانات الطلب'});
 try{s.json({id:place(parseInt(b.product_id),o)})}catch(e){s.status(409).json({error:e.message})}});
// الأدمن
app.get('/api/admin/me',(q,s)=>s.json({ok:authed(q)}));
app.get('/api/admin/stats',(q,s)=>need(q,s,()=>{
 const t=db.prepare(`select count(*) orders,coalesce(sum(qty),0) sold,coalesce(sum(qty*unit_price),0) revenue,coalesce(sum(qty*(unit_price-unit_cost)),0) profit from orders where status!='cancelled'`).get();
 const st=Object.fromEntries(db.prepare('select status,count(*) n from orders group by status').all().map(r=>[r.status,r.n]));
 s.json({...t,status:st,top:db.prepare(`select product_name name,sum(qty) q from orders where status!='cancelled' group by product_name order by q desc limit 5`).all(),
 inventory:db.prepare('select coalesce(sum(stock),0) units,coalesce(sum(stock*price),0) value from products').get(),
 low:db.prepare('select id,name,stock from products where stock<=? order by stock').all(LOW)})}));
app.get('/api/admin/products',(q,s)=>need(q,s,()=>s.json(db.prepare('select * from products order by id desc').all())));
const fields=b=>[clean(b.name,100),clean(b.description,1000),Math.max(0,parseInt(b.price)||0),Math.max(0,parseInt(b.cost)||0),Math.max(0,parseInt(b.stock)||0),/^\/uploads\/[\w.-]+$/.test(b.image||'')?b.image:''];
app.post('/api/admin/products',(q,s)=>need(q,s,()=>{const f=fields(q.body);if(!f[0]||!f[2])return s.status(400).json({error:'الاسم والسعر مطلوبان'});
 s.json({id:db.prepare('insert into products(name,description,price,cost,stock,image) values(?,?,?,?,?,?)').run(...f).lastInsertRowid})}));
app.put('/api/admin/products/:id',(q,s)=>need(q,s,()=>{const f=fields(q.body);if(!f[0]||!f[2])return s.status(400).json({error:'الاسم والسعر مطلوبان'});
 db.prepare('update products set name=?,description=?,price=?,cost=?,stock=?,image=? where id=?').run(...f,q.params.id);s.json({ok:1})}));
app.post('/api/admin/products/:id/restock',(q,s)=>need(q,s,()=>{const n=parseInt(q.body.qty);if(!n)return s.status(400).json({error:'كمية غير صحيحة'});
 db.prepare('update products set stock=max(0,stock+?) where id=?').run(n,q.params.id);s.json({ok:1})}));
app.delete('/api/admin/products/:id',(q,s)=>need(q,s,()=>{db.prepare('delete from products where id=?').run(q.params.id);s.json({ok:1})}));
app.post('/api/admin/upload',(q,s)=>need(q,s,()=>{const m=/^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(q.body.data||'');if(!m)return s.status(400).json({error:'صورة غير مدعومة (png/jpg/webp)'});
 const n=crypto.randomBytes(10).toString('hex')+'.'+(m[1]==='jpeg'?'jpg':m[1]);fs.writeFileSync(path.join(UP,n),Buffer.from(m[2],'base64'));s.json({url:'/uploads/'+n})}));
app.get('/api/admin/orders',(q,s)=>need(q,s,()=>s.json(db.prepare('select * from orders order by id desc limit 500').all())));
app.put('/api/admin/orders/:id/status',(q,s)=>need(q,s,()=>{const st=q.body.status,o=db.prepare('select * from orders where id=?').get(q.params.id);
 if(!o||!['new','done','cancelled'].includes(st))return s.status(400).json({error:'طلب غير صحيح'});
 if(o.status==='cancelled'&&st!=='cancelled')return s.status(409).json({error:'الطلب الملغى لا يمكن إعادته. سجّل طلباً جديداً'});
 db.transaction(()=>{if(st==='cancelled'&&o.status!=='cancelled')db.prepare('update products set stock=stock+? where id=?').run(o.qty,o.product_id);
 db.prepare('update orders set status=? where id=?').run(st,o.id)})();s.json({ok:1})}));
app.get('/admin',(q,s)=>s.sendFile(path.join(__dirname,'public/admin.html')));
app.use(express.static(path.join(__dirname,'public')));
app.listen(process.env.PORT||3000,()=>console.log('يعمل على المنفذ',process.env.PORT||3000));
