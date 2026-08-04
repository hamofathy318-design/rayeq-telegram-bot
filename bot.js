const TelegramBot = require('node-telegram-bot-api');

// الـ Token الخاص بك ومعرفك الشخصي
const token = '8790807471:AAHUURdmIp2TVEKC3guv1ntVsyCVH7hGdvU';
const ADMIN_CHAT_ID = '882255824';

const bot = new TelegramBot(token, { polling: true });

// قواعد بيانات مؤقتة في الذاكرة لتخزين الأكواد والأجهزة
const activationKeys = new Map(); // كود -> { days, expiresAt, isUsed, usedByDevice }
const devices = new Map();        // deviceId -> { isActivated, expiryDate, note }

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

// 1. توليد كود عشوائي (من يوم حتى سنة، مثلاً /gen 1 أو /gen 365)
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
    isUsed: false,
    usedByDevice: "",
    createdAt: Date.now()
  });

  bot.sendMessage(msg.chat.id, 
    `✅ **تم توليد الكود بنجاح!**\n\n` +
    `🔑 الكود: \`${randomCode}\`\n` +
    `⏳ المدة: ${days} يوم`, 
    { parse_mode: 'Markdown' }
  );
});

// 2. توليد كود مخصص (مثال: /custom VIPCODE 30)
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
    isUsed: false,
    usedByDevice: "",
    createdAt: Date.now()
  });

  bot.sendMessage(msg.chat.id, 
    `✅ **تم إنشاء الكود المخصص بنجاح!**\n\n` +
    `🔑 الكود: \`${customCode}\`\n` +
    `⏳ المدة: ${days} يوم`, 
    { parse_mode: 'Markdown' }
  );
});

// 3. حذف كود (مثال: /delete RAYEQ-1234AB)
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

// 4. حظر جهاز (مثال: /block DEV123)
bot.onText(/\/block (.+)/, (msg, match) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  
  const deviceId = match[1].trim();
  devices.set(deviceId, { isActivated: false, note: "محظور بواسطة الأدمن" });
  bot.sendMessage(msg.chat.id, `🚫 تم حظر الجهاز بنجاح:\n\`${deviceId}\``, { parse_mode: 'Markdown' });
});

// 5. إلغاء حظر جهاز (مثال: /unblock DEV123)
bot.onText(/\/unblock (.+)/, (msg, match) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  
  const deviceId = match[1].trim();
  if (devices.has(deviceId)) {
    devices.get(deviceId).isActivated = true;
  } else {
    devices.set(deviceId, { isActivated: true, note: "مفعل" });
  }
  bot.sendMessage(msg.chat.id, `✅ تم إلغاء الحظر والتفعيل للجهاز:\n\`${deviceId}\``, { parse_mode: 'Markdown' });
});

// 6. تفعيل جهاز مباشرة لفترة معينة (مثال: /activate DEV123 30)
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
    `📱 الجهاز: \`${deviceId}\`` +
    `\n⏳ المدة: ${days} يوم`, 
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
    text += `🔑 \`${code}\` (${data.days} يوم) - ${data.isUsed ? '🔴 مستخدم' : '🟢 متاح'}\n`;
  });

  bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
});

console.log("Bot running successfully and ready for control...");
