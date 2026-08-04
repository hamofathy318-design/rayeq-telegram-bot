const TelegramBot = require('node-telegram-bot-api');
const express = require('express');

const token = '8790807471:AAHUURdmIp2TVEKC3guv1ntVsyCVH7hGdvU';
const ADMIN_CHAT_ID = '882255824';

const bot = new TelegramBot(token, { polling: true });
const app = express();
app.use(express.json());

// قواعد البيانات المؤقتة
const activationKeys = new Map(); // الكواد
const devices = new Map();        // الأجهزة المفعلة (deviceId -> { expiryDate, days })
const pendingDevices = new Map(); // مؤقت للأزرار

// --- 1. جزء الـ API ليتواصل التطبيق مع البوت مباشرة ---
app.post('/api/verify', (req, res) => {
  const { deviceId, code } = req.body;

  if (!deviceId) {
    return res.status(400).json({ status: false, message: 'Device ID is required' });
  }

  // أ. التحقق إذا كان الجهاز محظوراً
  const deviceData = devices.get(deviceId);
  if (deviceData && deviceData.isBlocked) {
    return res.json({ status: false, message: 'هذا الجهاز محظور من الإدارة.' });
  }

  // ب. التحقق إذا كان الجهاز مفعل مسبقاً ولم ينتهِ وقته
  if (deviceData && deviceData.expiryDate > Date.now()) {
    const remainingDays = Math.ceil((deviceData.expiryDate - Date.now()) / (1000 * 60 * 60 * 24));
    return res.json({ 
      status: true, 
      message: 'الجهاز مفعل بنجاح', 
      expiresInDays: remainingDays 
    });
  }

  // ج. إذا تم إرسال كود تفعيل جديد لتشغيله
  if (code) {
    const keyData = activationKeys.get(code.trim());
    if (!keyData) {
      return res.json({ status: false, message: 'الكود غير صحيح.' });
    }
    if (keyData.isUsed) {
      return res.json({ status: false, message: 'هذا الكود مستخدم من قبل.' });
    }

    // تفعيل الكود وربطه بالجهاز
    const expiryDate = Date.now() + keyData.durationMillis;
    devices.set(deviceId, {
      isActivated: true,
      expiryDate: expiryDate,
      days: keyData.days,
      isBlocked: false
    });

    keyData.isUsed = true;
    keyData.usedByDevice = deviceId;

    // تنبيه الأدمن عبر تليجرام بعملية تفعيل ناجحة من التطبيق
    bot.sendMessage(ADMIN_CHAT_ID, 
      `🔔 **تم تفعيل جهاز جديد عبر التطبيق!**\n\n` +
      `📱 الجهاز: \`${deviceId}\`\n` +
      `🔑 الكود: \`${code}\`\n` +
      `⏳ المدة: ${keyData.days} يوم`, 
      { parse_mode: 'Markdown' }
    );

    return res.json({ 
      status: true, 
      message: 'تم تفعيل الكود بنجاح!', 
      expiresInDays: keyData.days 
    });
  }

  return res.json({ status: false, message: 'يرجى إدخال كود التفعيل.' });
});

// تشغيل سيرفر الويب على بورت Render
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Web server is running on port ${PORT}`);
});

// --- 2. أداء بوت تليجرام والأزرار التفاعلية ---
bot.onText(/\/start/, (msg) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  
  bot.sendMessage(msg.chat.id, 
    "أهلاً بك يا بطل في لوحة التحكم الاحترافية 🚀\n\n" +
    "📌 **طريقة التفعيل السريع:**\n" +
    "فقط قم بإرسال **Device ID** الخاص بالجهاز هنا، وسيعرض لك البوت أزرار المدة لتفعيله فوراً بضغطة زر!\n\n" +
    "الأوامر المتاحة:\n" +
    "🔹 `/gen [الأيام]` - توليد كود (مثال: `/gen 30`)\n" +
    "🔹 `/block [DeviceID]` - حظر جهاز\n" +
    "🔹 `/unblock [DeviceID]` - إلغاء حظر\n" +
    "🔹 `/list` - عرض الأكواد"
  );
});

// استقبال Device ID وإظهار الأزرار
bot.on('message', (msg) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  if (!msg.text || msg.text.startsWith('/')) return;

  const deviceId = msg.text.trim();
  pendingDevices.set(msg.chat.id, deviceId);

  bot.sendMessage(msg.chat.id, 
    `📱 الجهاز المطلوب تفعيله:\n\`${deviceId}\`\n\nاختر مدة التفعيل المباشر:`, 
    {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [
            { text: '⚡ 3 أيام', callback_data: 'days_3' },
            { text: '⚡ 7 أيام', callback_data: 'days_7' },
            { text: '⭐ 30 يوم', callback_data: 'days_30' }
          ],
          [
            { text: '🔥 90 يوم', callback_data: 'days_90' },
            { text: '👑 365 يوم (سنة)', callback_data: 'days_365' }
          ]
        ]
      }
    }
  );
});

// معالجة الضغط على الأزرار
bot.on('callback_query', (query) => {
  const chatId = query.message.chat.id;
  if (chatId.toString() !== ADMIN_CHAT_ID) return;

  const data = query.data;
  const deviceId = pendingDevices.get(chatId);

  if (!deviceId) {
    bot.answerCallbackQuery(query.id, { text: '❌ انتهت الصلاحية، أرسل Device ID من جديد.' });
    return;
  }

  const days = parseInt(data.replace('days_', ''));
  const durationMillis = days * 24 * 60 * 60 * 1000;
  const expiryDate = Date.now() + durationMillis;
  
  devices.set(deviceId, {
    isActivated: true,
    expiryDate: expiryDate,
    days: days,
    isBlocked: false
  });

  const code = "RAYEQ-" + Math.random().toString(36).substring(2, 8).toUpperCase();
  activationKeys.set(code, {
    days: days,
    durationMillis: durationMillis,
    isUsed: true,
    usedByDevice: deviceId
  });

  bot.editMessageText(
    `✅ **تم تفعيل الجهاز بنجاح!**\n\n` +
    `📱 الجهاز: \`${deviceId}\`\n` +
    `⏳ المدة: ${days} يوم\n` +
    `🔑 كود التوثيق: \`${code}\``,
    {
      chat_id: chatId,
      message_id: query.message.message_id,
      parse_mode: 'Markdown'
    }
  );

  pendingDevices.delete(chatId);
  bot.answerCallbackQuery(query.id, { text: 'تم التفعيل بنجاح ✅' });
});

// توليد كود يدوي
bot.onText(/\/gen (\d+)/, (msg, match) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  const days = parseInt(match[1]);
  const randomCode = "RAYEQ-" + Math.random().toString(36).substring(2, 8).toUpperCase();
  const durationMillis = days * 24 * 60 * 60 * 1000;

  activationKeys.set(randomCode, { days, durationMillis, isUsed: false, usedByDevice: "" });
  bot.sendMessage(msg.chat.id, `✅ تم توليد الكود:\n\`${randomCode}\` (${days} يوم)`, { parse_mode: 'Markdown' });
});

// حظر جهاز
bot.onText(/\/block (.+)/, (msg, match) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  const deviceId = match[1].trim();
  if (devices.has(deviceId)) {
    devices.get(deviceId).isBlocked = true;
  } else {
    devices.set(deviceId, { isBlocked: true, expiryDate: 0 });
  }
  bot.sendMessage(msg.chat.id, `🚫 تم حظر الجهاز:\n\`${deviceId}\``, { parse_mode: 'Markdown' });
});

// إلغاء حظر جهاز
bot.onText(/\/unblock (.+)/, (msg, match) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  const deviceId = match[1].trim();
  if (devices.has(deviceId)) {
    devices.get(deviceId).isBlocked = false;
  }
  bot.sendMessage(msg.chat.id, `✅ تم إلغاء حظر الجهاز:\n\`${deviceId}\``, { parse_mode: 'Markdown' });
});

// قائمة الأكواد
bot.onText(/\/list/, (msg) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  if (activationKeys.size === 0) return bot.sendMessage(msg.chat.id, "📭 لا توجد أكواد.");

  let text = "📋 **الأكواد المسجلة:**\n\n";
  activationKeys.forEach((data, code) => {
    text += `🔑 \`${code}\` (${data.days} يوم) - ${data.isUsed ? '🔴 مفعل لـ ' + data.usedByDevice : '🟢 متاح'}\n`;
  });
  bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
});

console.log("Pro Bot & API running successfully...");
