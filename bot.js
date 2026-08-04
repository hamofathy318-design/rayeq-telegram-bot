const TelegramBot = require('node-telegram-bot-api');

const token = '8790807471:AAHUURdmIp2TVEKC3guv1ntVsyCVH7hGdvU';
const ADMIN_CHAT_ID = '882255824';

const bot = new TelegramBot(token, { polling: true });

const activationKeys = new Map(); 
const devices = new Map();        
// مؤقت لحفظ الـ Device ID الذي أرسله الأدمن قبل اختيار الأيام
const pendingDevices = new Map(); 

bot.onText(/\/start/, (msg) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  
  bot.sendMessage(msg.chat.id, 
    "أهلاً بك يا بطل في لوحة التحكم المحدثة 🚀\n\n" +
    "📌 **طريقة الاستخدام السريعة:**\n" +
    "فقط قم بإرسال **Device ID** الخاص بالأجهزة، وسيظهر لك بوت الأزرار لتختار مدة التفعيل فوراً بضغطة زر واحدة!\n\n" +
    "الأوامر اليدوية المتاحة:\n" +
    "🔹 `/gen [الأيام]` - توليد كود (مثال: `/gen 30`)\n" +
    "🔹 `/delete [الكود]` - حذف كود\n" +
    "🔹 `/block [DeviceID]` - حظر جهاز\n" +
    "🔹 `/unblock [DeviceID]` - إلغاء حظر\n" +
    "🔹 `/list` - عرض الأكواد"
  );
});

// استقبال أي نص (لو كان Device ID) وعرض أزرار المدة له
bot.on('message', (msg) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  if (!msg.text || msg.text.startsWith('/')) return;

  const deviceId = msg.text.trim();
  pendingDevices.set(msg.chat.id, deviceId);

  // إرسال رسالة مع أزرار تفاعلية لاختيار المدة
  bot.sendMessage(msg.chat.id, 
    `📱 الجهاز المرسل:\n\`${deviceId}\`\n\nاختر مدة التفعيل المطلوبة لهذا الجهاز:`, 
    {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [
            { text: '⚡ 3 أيام', callback_data: 'days_3' },
            { text: '⚡ 7 أيام', callback_data: 'days_7' },
            { text: '⚡ 15 يوم', callback_data: 'days_15' }
          ],
          [
            { text: '⭐ 30 يوم (شهر)', callback_data: 'days_30' },
            { text: '⭐ 90 يوم (3 شهور)', callback_data: 'days_90' }
          ],
          [
            { text: '🔥 180 يوم (6 شهور)', callback_data: 'days_180' },
            { text: '👑 365 يوم (سنة)', callback_data: 'days_365' }
          ]
        ]
      }
    }
  );
});

// التعامل مع الضغط على الأزرار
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
  const expiryDate = Date.now() + (days * 24 * 60 * 60 * 1000);
  
  // حفظ التفعيل للجهاز
  devices.set(deviceId, {
    isActivated: true,
    expiryDate: expiryDate,
    note: `تفعيل لمدة ${days} يوم عبر الأزرار`
  });

  // توليد كود خاص بهذا التفعيل للتوثيق
  const code = "RAYEQ-" + Math.random().toString(36).substring(2, 8).toUpperCase();
  activationKeys.set(code, {
    days: days,
    isUsed: true,
    usedByDevice: deviceId
  });

  bot.editMessageText(
    `✅ **تم التفعيل بنجاح عبر الأزرار!**\n\n` +
    `📱 الجهاز: \`${deviceId}\`\n` +
    `⏳ المدة: ${days} يوم\n` +
    `🔑 الكود الموثق: \`${code}\``,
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

  activationKeys.set(randomCode, { days: days, isUsed: false, usedByDevice: "" });
  bot.sendMessage(msg.chat.id, `✅ الكود: \`${randomCode}\` (${days} يوم)`, { parse_mode: 'Markdown' });
});

// حذف كود
bot.onText(/\/delete (.+)/, (msg, match) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  const code = match[1].trim();
  if (activationKeys.has(code)) {
    activationKeys.delete(code);
    bot.sendMessage(msg.chat.id, `🗑️ تم حذف الكود \`${code}\``, { parse_mode: 'Markdown' });
  } else {
    bot.sendMessage(msg.chat.id, `❌ غير موجود.`);
  }
});

// عرض الأكواد
bot.onText(/\/list/, (msg) => {
  if (msg.chat.id.toString() !== ADMIN_CHAT_ID) return;
  if (activationKeys.size === 0) return bot.sendMessage(msg.chat.id, "📭 لا توجد أكواد.");

  let text = "📋 **الأكواد المسجلة:**\n\n";
  activationKeys.forEach((data, code) => {
    text += `🔑 \`${code}\` (${data.days} يوم) - ${data.isUsed ? '🔴 مفعل لـ ' + data.usedByDevice : '🟢 متاح'}\n`;
  });
  bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
});

console.log("Bot running with inline buttons support...");
