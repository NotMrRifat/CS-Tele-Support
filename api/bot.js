/**
 * EliteCoinSwap Support & Live Chat Ticketing Bot
 * Upgraded Version: Direct Topic to Inbox Routing (No message reply needed)
 */

const { Telegraf } = require('telegraf');

const BOT_TOKEN = process.env.BOT_TOKEN; 
const ADMIN_GROUP_ID = process.env.ADMIN_GROUP_ID;

const bot = new Telegraf(BOT_TOKEN);

// সেশন এবং লাইভ চ্যাট ট্র্যাকিং ম্যাপ
const userSessions = {};     // chatId -> session object
const topicToUserMap = {};   // threadId -> chatId (অ্যাডমিন চ্যাট রাউটিং এর জন্য)

// মেইন মেনু কিবোর্ড
const getMainMainMenuKeyboard = () => ({
  reply_markup: {
    inline_keyboard: [
      [{ text: '📊 Live Exchange Rates', callback_data: 'menu_rates' }],
      [{ text: '⏳ Delayed / Pending Orders', callback_data: 'menu_delayed' }],
      [{ text: '⚠️ Security & Scam Alert', callback_data: 'menu_security' }],
      [{ text: '🧑‍💻 Talk to Agent (Create Ticket)', callback_data: 'start_ticket' }]
    ]
  }
});

const getBackToMenuKeyboard = () => ({
  reply_markup: {
    inline_keyboard: [[{ text: '🔙 Back to Main Menu', callback_data: 'back_to_menu' }]]
  }
});

// ১. স্টার্ট কমান্ড
bot.start(async (ctx) => {
  const chatId = ctx.chat.id;
  
  if (userSessions[chatId] && userSessions[chatId].step === 'active_chat') {
    return ctx.reply('⚠️ You have an active support ticket open. Please type your message here, and our agents will respond.');
  }

  userSessions[chatId] = { step: 'idle', name: '', phone: '', issue: '', threadId: null };

  const welcomeText = `👋 **Welcome to EliteCoinSwap Support!**\n\n` +
                      `I am your automated digital assistant. If you have questions about your BDT 🔄 USDT / Crypto exchanges, or need assistance with an ongoing transaction, please select an option from the menu below:`;

  return ctx.replyWithMarkdown(welcomeText, getMainMainMenuKeyboard());
});

// FAQ হ্যান্ডলারস
bot.action('menu_rates', async (ctx) => {
  try { await ctx.answerCbQuery();
    const text = `📊 **EliteCoinSwap Live Rates & Fees**\n\n• **Rates:** Our exchange rates are dynamically linked with the global market and updated every minute.\n• **Fees:** All network fees and processing charges are already included.\n\n💡 _To view live rates right now, please use our main operational bot: @EliteCoinSwapBot_`;
    await ctx.editMessageText(text, { parse_mode: 'Markdown', ...getBackToMenuKeyboard() });
  } catch (err) { console.error(err); }
});

bot.action('menu_delayed', async (ctx) => {
  try { await ctx.answerCbQuery();
    const text = `⏳ **Delayed or Pending Exchange Guide**\n\n95% of transactions are automatically completed within **5 to 30 minutes**. If your order is pending, it could be due to manual verification times of mobile banking networks or blockchain congestion.\n\n💡 **Action Required:** Please wait at least **30 minutes** from payment initiation.`;
    await ctx.editMessageText(text, { parse_mode: 'Markdown', ...getBackToMenuKeyboard() });
  } catch (err) { console.error(err); }
});

bot.action('menu_security', async (ctx) => {
  try { await ctx.answerCbQuery();
    const text = `⚠️ **CRITICAL SECURITY ALERT**\n\n• **Official Bot Only:** Always conduct exchanges inside: @EliteCoinSwapBot.\n• **No Direct Messages:** Our admins will **NEVER** message you first in private asking for money.\n• **Scam Protection:** If someone claims to be from EliteCoinSwap over private chat, report and block them immediately.`;
    await ctx.editMessageText(text, { parse_mode: 'Markdown', ...getBackToMenuKeyboard() });
  } catch (err) { console.error(err); }
});

bot.action('back_to_menu', async (ctx) => {
  try { await ctx.answerCbQuery();
    const welcomeText = `👋 **Welcome to EliteCoinSwap Support!**\n\nI am your automated digital assistant. Please select an option from the menu below to proceed:`;
    await ctx.editMessageText(welcomeText, { parse_mode: 'Markdown', ...getMainMainMenuKeyboard() });
  } catch (err) { console.error(err); }
});

// টিকিট ফ্লো শুরু
bot.action('start_ticket', async (ctx) => {
  try { await ctx.answerCbQuery();
    const chatId = ctx.chat.id;
    if (userSessions[chatId] && userSessions[chatId].step === 'active_chat') {
      return ctx.reply('⚠️ System Lock: You already have an active ticket open! Please just type your query here.');
    }
    userSessions[chatId] = { step: 'ask_name', name: '', phone: '', issue: '', threadId: null };
    return ctx.replyWithMarkdown('📝 Excellent. Let\'s gather details.\n\nPlease enter your **Full Name**:');
  } catch (err) { console.error(err); }
});

// টিকিট ক্লোজ করা (/close)
bot.command('close', async (ctx) => {
  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
    const threadId = ctx.message.message_thread_id;
    if (!threadId) return;

    // টপিক আইডি দিয়ে ম্যাপ থেকে ইউজারের চ্যাট আইডি খুঁজে বের করা
    const targetUserId = topicToUserMap[threadId];

    try {
      await ctx.replyWithMarkdown('🔒 **Ticket closing process initiated...**');

      // টপিক ক্লোজ এবং রিনেম করা
      await ctx.telegram.callApi('editForumTopic', { chat_id: ADMIN_GROUP_ID, message_thread_id: threadId, name: `❌ CLOSED TICKET` });
      await ctx.telegram.callApi('closeForumTopic', { chat_id: ADMIN_GROUP_ID, message_thread_id: threadId });

      if (targetUserId) {
        // ইউজারের সেশন ফ্রি করা
        userSessions[targetUserId] = { step: 'idle', name: '', phone: '', issue: '', threadId: null };
        delete topicToUserMap[threadId]; // ম্যাপ ক্লিয়ার করা

        await ctx.telegram.sendMessage(targetUserId, `✅ **Your support ticket has been closed by the agent.**\n\nThank you for choosing EliteCoinSwap! Type /start if you need to open a new ticket.`);
      }
    } catch (e) {
      console.error(e);
      ctx.reply('❌ Error closing the ticket. Ensure bot has admin rights.');
    }
  } else {
    ctx.reply('⚠️ Access Denied: Only support agents can close tickets from the admin group.');
  }
});

// ৫. মেসেজ রাউটিং (ইউজার এবং অ্যাডমিন চ্যাট হ্যান্ডলার)
bot.on('message', async (ctx) => {
  const chatId = ctx.chat.id;

  // 🔴 পার্ট এ: অ্যাডমিন যখন টপিকের ভেতর মেসেজ দেবে (সরাসরি কাস্টমারের কাছে যাবে)
  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
    const threadId = ctx.message.message_thread_id;
    if (!threadId) return; // মেইন গ্রুপে মেসেজ দিলে ইগনোর করবে

    // টপিক আইডি থেকে ইউজারের আইডি খুঁজে বের করা
    const targetUserId = topicToUserMap[threadId];
    if (!targetUserId) return; // যদি এই টপিকের কোনো একটিভ কাস্টমার না থাকে

    if (ctx.message.text && ctx.message.text.startsWith('/close')) return; // ইগনোর ক্লোজ কমান্ড

    try {
      // অ্যাডমিন টপিকের ভেতর যা-ই টাইপ করবে (নরমাল মেসেজ), তা সরাসরি ইউজারের ইনবক্সে যাবে
      if (ctx.message.text) {
        await ctx.telegram.sendMessage(targetUserId, `🧑‍💻 **Agent:** ${ctx.message.text}`);
      } else if (ctx.message.photo) {
        const photoId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
        await ctx.telegram.sendPhoto(targetUserId, photoId, { caption: `🧑‍💻 **Agent:** ${ctx.message.caption || ''}` });
      } else if (ctx.message.document) {
        await ctx.telegram.sendDocument(targetUserId, ctx.message.document.file_id, { caption: `🧑‍💻 **Agent:** ${ctx.message.caption || ''}` });
      }
    } catch (err) {
      ctx.reply('❌ Failed to send message. Customer might have blocked the bot.');
    }
    return;
  }

  // 🔵 পার্ট বি: ইউজার যখন তার ব্যক্তিগত ইনবক্স থেকে মেসেজ দেবে
  const session = userSessions[chatId] || { step: 'idle' };

  // চ্যাট একটিভ থাকলে কাস্টমারের মেসেজ সরাসরি টপিকে যাবে
  if (session.step === 'active_chat') {
    try {
      if (ctx.message.text) {
        await ctx.telegram.sendMessage(ADMIN_GROUP_ID, `👤 **Customer:** ${ctx.message.text}`, { message_thread_id: session.threadId });
      } else if (ctx.message.photo) {
        const photoId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
        await ctx.telegram.sendPhoto(ADMIN_GROUP_ID, photoId, { caption: `👤 **Customer:** ${ctx.message.caption || ''}`, message_thread_id: session.threadId });
      } else if (ctx.message.document) {
        await ctx.telegram.sendDocument(ADMIN_GROUP_ID, ctx.message.document.file_id, { caption: `👤 **Customer:** ${ctx.message.caption || ''}`, message_thread_id: session.threadId });
      }
    } catch (e) {
      ctx.reply('⚠️ Error connecting to support staff. Please wait.');
    }
    return;
  }

  // ফর্ম হ্যান্ডলিং
  if (session.step === 'ask_name') {
    session.name = ctx.message.text;
    session.step = 'ask_phone';
    return ctx.replyWithMarkdown('📞 Thank you. Now please enter your active **Phone Number**:');
  } 
  
  if (session.step === 'ask_phone') {
    session.phone = ctx.message.text;
    session.step = 'ask_issue';
    return ctx.replyWithMarkdown('🛠️ Finally, please describe your **Problem / Order Details** in full detail:');
  } 
  
  if (session.step === 'ask_issue') {
    session.issue = ctx.message.text;

    await ctx.replyWithMarkdown('✅ **Your ticket has been created successfully!**\n\nAn agent will review your case and respond to you directly inside this chat shortly.');

    try {
      const topicTitle = `🎫 ${session.name}`;
      
      // ফোরাম টপিক তৈরি
      const topicResult = await ctx.telegram.callApi('createForumTopic', { chat_id: ADMIN_GROUP_ID, name: topicTitle });
      const assignedThreadId = topicResult.message_thread_id;

      // নতুন টপিকে টিকিট ডিটেইলস কার্ড পাঠানো
      const ticketCard = `🎫 **NEW SUPPORT TICKET OPENED**\n` +
                         `───────────────────\n` +
                         `👤 **Client Name:** ${session.name}\n` +
                         `📞 **Phone/Contact:** ${session.phone}\n` +
                         `🆔 **User ID:** ${chatId}\n` +
                         `📝 **Issue Details:** ${session.issue}\n` +
                         `───────────────────\n` +
                         `💬 *Just type normally in this topic to chat with the client.*\n` +
                         `🔒 *Type /close to end this session.*`;

      await ctx.telegram.sendMessage(ADMIN_GROUP_ID, ticketCard, { message_thread_id: assignedThreadId });

      // 🚀 সবচেয়ে গুরুত্বপূর্ণ: সেশন ও টপিক ম্যাপে ডেটা লক করা
      userSessions[chatId] = { step: 'active_chat', threadId: assignedThreadId };
      topicToUserMap[assignedThreadId] = chatId; // টপিক আইডির সাথে চ্যাট আইডি লিংক করা হলো

    } catch (error) {
      console.error(error);
      ctx.reply('❌ Error generating ticket thread. Contact admin.');
    }
    return;
  }

  if (session.step === 'idle') {
    return ctx.replyWithMarkdown('⚠️ Please click on the menu buttons or type /start to use the support system.');
  }
});

module.exports = async (req, res) => {
  if (req.method === 'POST') {
    try { await bot.handleUpdate(req.body, res); } catch (err) { res.status(500).send("Error"); }
  } else {
    res.status(200).send('Bot Running');
  }
};