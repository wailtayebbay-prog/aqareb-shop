# متجر عقارب: متجر ساعات مع لوحة تحكم

## التشغيل محلياً
```
npm install
ADMIN_PASSWORD="كلمة-مرور-قوية" npm start
```
المتجر: http://localhost:3000  |  لوحة الأدمن: http://localhost:3000/admin

## النشر (مثال: Render.com)
1. ارفع المجلد إلى مستودع GitHub خاص.
2. في Render: New > Web Service، اختر المستودع. Build: `npm install`، Start: `npm start`.
3. Environment: أضف `ADMIN_PASSWORD` (8 أحرف فأكثر) و `SESSION_SECRET` (نص عشوائي طويل).
4. مهم: أضف Disk دائماً (Persistent Disk) مسار `/data` وعيّن `DATA_DIR=/data`، وإلا تُفقد قاعدة البيانات والصور عند كل إعادة نشر.
5. فعّل HTTPS (يأتي تلقائياً)، وتجد الرابطين: `https://اسمك.onrender.com` و `/admin`.
يصلح أيضاً أي VPS أو Railway أو Hostinger (Node.js 18+).

## متغيرات البيئة
ADMIN_PASSWORD (إجباري) | SESSION_SECRET | DATA_DIR | LOW_STOCK (حد تنبيه المخزون، الافتراضي 3) | PORT

## ملاحظات
- الصور: ارفعها من لوحة الأدمن عند إضافة الساعة أو تعديلها.
- إلغاء طلب يعيد كميته للمخزون تلقائياً، والطلب الملغى لا يمكن إعادته.
- التنبيه عند انخفاض المخزون أو نفاده يظهر شريطاً أحمر في أعلى لوحة التحكم، وتتحدث اللوحة كل 15 ثانية.
- خذ نسخة احتياطية دورية من `data/shop.db`.
