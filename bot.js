const TelegramBot = require('node-telegram-bot-api');
const express = require('express');

// الـ Token الخاص بك ومعرفك الشخصي
const token = '8790807471:AAHUURdmIp2TVEKC3guv1ntVsyCVH7hGdvU';
const ADMIN_CHAT_ID = '882255824';

const bot = new TelegramBot(token, { polling: true });

// إعداد سيرفر الـ Express لاستقبال طلبات تطبيق الأندرويد
const app = express();
app.use(express.json());

// قواعد بيانات مؤقتة في الذاكرة لتخزين الأكواد والأجهزة
const activationKeys = new Map(); // كود -> { days, durationMillis, createdAt }
const devices = new Map();        // deviceId -> { isActivated, expiryDate, note }

// ==================== أواَمْر بوت التليجرام للأدمن ====================

// رسالة البدء والترحيب
bot.onText(/\/start/, (msg) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  
  bot.sendMessage(msg.chat.id, 
    "أهلاً بك يا بطل في لوحة التحكم الكاملة عبر البوت 🚀\n\n" +
    "الأوامر المتاحة:\n" +
    "🔹 `/gen [الأيام]` - توليد كود (مثال: `/gen 30` أو `/gen 365`)\n" +
    "🔹 `/custom [الكود] [الأيام]` - توليد كود مخصص (مثال: `/custom MYCODE 15`)\n" +
    "🔹 `/delete [الكود]` - حذف كود معين\n" +
    "🔹 `/block [DeviceID]` - حظر جهاز\n" +
    "🔹 `/unblock [DeviceID]` - إلغاء حظر جهاز\n" +
    "🔹 `/activate [DeviceID] [الأيام]` - تفعيل جهاز مباشرة (من يوم إلى سنة)\n" +
    "🔹 `/list` - عرض الأكواد النشطة حالياً"
  );
});

// 1. توليد كود عشوائي
bot.onText(/\/gen (\d+)/, (msg, match) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  
  const days = parseInt(match[1]);
  if (days < 1 || days > 365) {
    return bot.sendMessage(msg.chat.id, "❌ المدة يجب أن تكون بين 1 يوم و 365 يوم (سنة كاملة).");
  }

  const randomCode = "RAYEQ-" + Math.random().toString(36).substring(2, 8).toUpperCase();
  const durationMillis = days * 24 * 60 * 60 * 1000;

  activationKeys.set(randomCode, {
    days: days,
    durationMillis: durationMillis,
    createdAt: Date.now()
  });

  bot.sendMessage(msg.chat.id, 
    `✅ **تم توليد الكود بنجاح!**\n\n` +
    `🔑 الكود: \`${randomCode}\`\n` +
    `⏳ المدة: ${days} يوم`, 
    { parse_mode: 'Markdown' }
  );
});

// 2. توليد كود مخصص
bot.onText(/\/custom (\S+) (\d+)/, (msg, match) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  
  const customCode = match[1].trim();
  const days = parseInt(match[2]);

  if (days < 1 || days > 365) {
    return bot.sendMessage(msg.chat.id, "❌ المدة يجب أن تكون بين 1 يوم و 365 يوم.");
  }

  const durationMillis = days * 24 * 60 * 60 * 1000;

  activationKeys.set(customCode, {
    days: days,
    durationMillis: durationMillis,
    createdAt: Date.now()
  });

  bot.sendMessage(msg.chat.id, 
    `✅ **تم إنشاء الكود المخصص بنجاح!**\n\n` +
    `🔑 الكود: \`${customCode}\`\n` +
    `⏳ المدة: ${days} يوم`, 
    { parse_mode: 'Markdown' }
  );
});

// 3. حذف كود يدوياً
bot.onText(/\/delete (.+)/, (msg, match) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  
  const code = match[1].trim();
  if (activationKeys.has(code)) {
    activationKeys.delete(code);
    bot.sendMessage(msg.chat.id, `🗑️ تم حذف الكود \`${code}\` بنجاح.`, { parse_mode: 'Markdown' });
  } else {
    bot.sendMessage(msg.chat.id, `❌ الكود غير موجود.`);
  }
});

// 4. حظر جهاز
bot.onText(/\/block (.+)/, (msg, match) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  
  const deviceId = match[1].trim();
  devices.set(deviceId, { isActivated: false, expiryDate: 0, note: "محظور بواسطة الأدمن" });
  bot.sendMessage(msg.chat.id, `🚫 تم حظر الجهاز بنجاح:\n\`${deviceId}\``, { parse_mode: 'Markdown' });
});

// 5. إلغاء حظر جهاز
bot.onText(/\/unblock (.+)/, (msg, match) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  
  const deviceId = match[1].trim();
  if (devices.has(deviceId)) {
    const dev = devices.get(deviceId);
    dev.isActivated = true;
  } else {
    devices.set(deviceId, { isActivated: true, expiryDate: Date.now() + (30 * 24 * 60 * 60 * 1000), note: "مفعل" });
  }
  bot.sendMessage(msg.chat.id, `✅ تم إلغاء الحظر وتفعيل الجهاز:\n\`${deviceId}\``, { parse_mode: 'Markdown' });
});

// 6. تفعيل جهاز مباشرة
bot.onText(/\/activate (\S+) (\d+)/, (msg, match) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  
  const deviceId = match[1].trim();
  const days = parseInt(match[2]);
  
  const expiryDate = Date.now() + (days * 24 * 60 * 60 * 1000);
  devices.set(deviceId, {
    isActivated: true,
    expiryDate: expiryDate,
    note: `تفعيل مباشر لمدة ${days} يوم`
  });

  bot.sendMessage(msg.chat.id, 
    `⚡ **تم تفعيل الجهاز بنجاح!**\n\n` +
    `📱 الجهاز: \`${deviceId}\`\n` +
    `⏳ المدة: ${days} يوم`, 
    { parse_mode: 'Markdown' }
  );
});

// 7. عرض قائمة الأكواد المتوفرة
bot.onText(/\/list/, (msg) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;

  if (activationKeys.size === 0) {
    return bot.sendMessage(msg.chat.id, "📭 لا توجد أكواد مولدة حالياً.");
  }

  let text = "📋 **قائمة الأكواد المتاحة:**\n\n";
  activationKeys.forEach((data, code) => {
    text += `🔑 \`${code}\` (${data.days} يوم)\n`;
  });

  bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
});


// ==================== السيرفر (API) لتطبيق الأندرويد ====================

app.post('/api/verify', (req, res) => {
    const { deviceId, code } = req.body;

    if (!deviceId) {
        return res.json({ status: false, message: "معرف الجهاز مفقود" });
    }

    // 1. التحقق مما إذا كان الجهاز محظوراً
    const deviceData = devices.get(deviceId);
    if (deviceData && deviceData.isActivated === false) {
        return res.json({ status: false, message: "هذا الجهاز محظور من استخدام التطبيق." });
    }

    // 2. إذا تم إرسال deviceId فقط (فحص الاشتراك الحالي من MainActivity)
    if (!code) {
        if (deviceData && deviceData.isActivated && deviceData.expiryDate > Date.now()) {
            const remainingMillis = deviceData.expiryDate - Date.now();
            const daysLeft = Math.ceil(remainingMillis / (1000 * 60 * 60 * 24));
            return res.json({ status: true, daysLeft: daysLeft });
        } else {
            return res.json({ status: false, message: "انتهت صلاحية الاشتراك أو الجهاز غير مفعل" });
        }
    }

    // 3. إذا أرسل المستخدم كود تفعيل (من ActivationActivity)
    const keyData = activationKeys.get(code);
    if (!keyData) {
        return res.json({ status: false, message: "كود التفعيل غير صحيح أو تم استخدامه مسبقاً!" });
    }

    // حساب تاريخ انتهاء الصلاحية الجديد
    const expiryDate = Date.now() + keyData.durationMillis;

    // حذف الكود فوراً من الذاكرة لكي لا يمكن استخدامه مرة أخرى
    activationKeys.delete(code);

    // تسجيل الجهاز وتفعيله
    devices.set(deviceId, {
        isActivated: true,
        expiryDate: expiryDate,
        note: `تم التفعيل بواسطة الكود: ${code}`
    });

    return res.json({
        status: true,
        message: `تم التفعيل بنجاح لمدة ${keyData.days} يوم!`,
        daysLeft: keyData.days
    });
});

// تشغيل السيرفر على البورت الذي يحدده Render
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Bot running successfully and API Server is listening on port ${PORT}...`);
});
