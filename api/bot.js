/**
 * EliteCoinSwap Support & Live Chat Ticketing Bot - Ultimate Edition
 * Features: HTML Formatting, Dual-Side Closing, Quick Commands, Session Lock
 */

const { Telegraf } = require('telegraf');

const BOT_TOKEN = process.env.BOT_TOKEN; 
const ADMIN_GROUP_ID = process.env.ADMIN_GROUP_ID;

const bot = new Telegraf(BOT_TOKEN);

// গ্লোবাল সেশন এবং রাউটিং ম্যাপ
const userSessions = {};     // chatId -> session object
const topicToUserMap = {};   // threadId -> chatId

// প্রফেশনাল মেইন মেনু কিবোর্ড (HTML সাপোর্টেড)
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

// টিকিট লক মেসেজ জেনারেটর
const sendTicketLockWarning = (ctx) => {
  return ctx.replyWithHTML(
    `⚠️ <b>System Restriction!</b>\n\n` +
    `You currently have an <b>active support ticket</b> open. You cannot access other sections or commands right now.\n\n` +
    `👉 Please chat with the agent here, or type <b>/close</b> to end this ticket before doing anything else.`
  );
};

// ১. স্টার্ট কমান্ড হ্যান্ডলার
bot.start(async (ctx) => {
  const chatId = ctx.chat.id;
  
  // যদি ইউজার গ্রুপে স্টার্ট দেয়, ইগনোর করবে
  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') return;

  // লক চেক
  if (userSessions[chatId] && userSessions[chatId].step === 'active_chat') {
    return sendTicketLockWarning(ctx);
  }

  userSessions[chatId] = { step: 'idle', name: '', phone: '', issue: '', threadId: null };

  const welcomeText = `👋 <b>Welcome to EliteCoinSwap Support!</b>\n\n` +
                      `I am your automated digital assistant. If you have questions about your BDT 🔄 USDT / Crypto exchanges, or need assistance with an ongoing transaction, please select an option from the menu below:`;

  return ctx.replyWithHTML(welcomeText, getMainMainMenuKeyboard());
});

// কুইক কমান্ড: /open_ticket (সরাসরি টিকিট শুরু করার জন্য)
bot.command('open_ticket', async (ctx) => {
  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') return;
  const chatId = ctx.chat.id;

  if (userSessions[chatId] && userSessions[chatId].step === 'active_chat') {
    return sendTicketLockWarning(ctx);
  }

  userSessions[chatId] = { step: 'ask_name', name: '', phone: '', issue: '', threadId: null };
  return ctx.replyWithHTML('📝 <b>Excellent. Let\'s gather your details.</b>\n\nPlease enter your <b>Full Name</b>:');
});

// কুইক কমান্ড: /close (উভয় পক্ষ টিকিট ক্লোজ করতে পারবে)
bot.command('close', async (ctx) => {
  const chatId = ctx.chat.id;

  // 🔴 অ্যাডমিন গ্রুপ থেকে ক্লোজ করা হলে
  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
    const threadId = ctx.message.message_thread_id;
    if (!threadId) return;

    const targetUserId = topicToUserMap[threadId];

    try {
      await ctx.replyWithHTML('🔒 <b>Ticket closing process initiated by Agent...</b>');

      // টপিক ক্লোজ এবং রিনেম
      await ctx.telegram.callApi('editForumTopic', { chat_id: ADMIN_GROUP_ID, message_thread_id: threadId, name: `❌ CLOSED BY AGENT` });
      await ctx.telegram.callApi('closeForumTopic', { chat_id: ADMIN_GROUP_ID, message_thread_id: threadId });

      if (targetUserId) {
        userSessions[targetUserId] = { step: 'idle', name: '', phone: '', issue: '', threadId: null };
        delete topicToUserMap[threadId];

        await ctx.telegram.sendMessage(
          targetUserId, 
          `✅ <b>Your support ticket has been successfully resolved and CLOSED by our Support Agent.</b>\n\n` +
          `Thank you for using EliteCoinSwap! If you have any new queries, please type <b>/start</b> to open a fresh menu.`,
          { parse_mode: 'HTML' }
        );
      }
    } catch (e) {
      console.error(e);
      ctx.reply('❌ Error closing the ticket. Check bot permissions.');
    }
    return;
  }

  // 🔵 কাস্টমার যখন নিজের ইনবক্স থেকে /close করবে
  if (userSessions[chatId] && userSessions[chatId].step === 'active_chat') {
    const threadId = userSessions[chatId].threadId;

    try {
      // কাস্টমার ইনবক্সে কনফার্মেশন
      await ctx.replyWithHTML(
        `✅ <b>Your support ticket has been successfully resolved and CLOSED by you (Customer).</b>\n\n` +
        `If you need help again in the future, just type <b>/start</b> to open a new session.`
      );

      // অ্যাডমিন গ্রুপে টপিক ক্লোজ ও রিনেম করা এবং নোটিফাই করা
      if (threadId) {
        await ctx.telegram.sendMessage(ADMIN_GROUP_ID, `🔒 <b>Ticket has been CLOSED by the Customer.</b>`, { message_thread_id: threadId });
        await ctx.telegram.callApi('editForumTopic', { chat_id: ADMIN_GROUP_ID, message_thread_id: threadId, name: `❌ CLOSED BY CUSTOMER` });
        await ctx.telegram.callApi('closeForumTopic', { chat_id: ADMIN_GROUP_ID, message_thread_id: threadId });
        
        delete topicToUserMap[threadId];
      }
      
      userSessions[chatId] = { step: 'idle', name: '', phone: '', issue: '', threadId: null };
    } catch (err) {
      console.error(err);
    }
  } else {
    ctx.replyWithHTML('⚠️ You do not have any active support ticket to close right now.');
  }
});

// ইনলাইন বাটন হ্যান্ডলারস (FAQ)
bot.action('menu_rates', async (ctx) => {
  const chatId = ctx.chat.id;
  if (userSessions[chatId] && userSessions[chatId].step === 'active_chat') { return ctx.answerCbQuery('Locked!', { show_alert: true }); }
  try { await ctx.answerCbQuery();
    const text = `📊 <b>EliteCoinSwap Live Rates & Fees</b>\n\n• <b>Rates:</b> Our exchange rates are dynamically linked with the global market and updated every minute.\n• <b>Fees:</b> All network fees and processing charges are already included.\n\n💡 <i>To view live rates right now, please use our main operational bot: @EliteCoinSwapBot</i>`;
    await ctx.editMessageText(text, { parse_mode: 'HTML', ...getBackToMenuKeyboard() });
  } catch (err) { console.error(err); }
});

bot.action('menu_delayed', async (ctx) => {
  const chatId = ctx.chat.id;
  if (userSessions[chatId] && userSessions[chatId].step === 'active_chat') { return ctx.answerCbQuery('Locked!', { show_alert: true }); }
  try { await ctx.answerCbQuery();
    const text = `⏳ <b>Delayed or Pending Exchange Guide</b>\n\n95% of transactions are automatically completed within <b>5 to 30 minutes</b>. If your order is pending, it could be due to manual verification times of mobile banking networks or blockchain congestion.\n\n💡 <b>Action Required:</b> Please wait at least <b>30 minutes</b> from payment initiation.`;
    await ctx.editMessageText(text, { parse_mode: 'HTML', ...getBackToMenuKeyboard() });
  } catch (err) { console.error(err); }
});

bot.action('menu_security', async (ctx) => {
  const chatId = ctx.chat.id;
  if (userSessions[chatId] && userSessions[chatId].step === 'active_chat') { return ctx.answerCbQuery('Locked!', { show_alert: true }); }
  try { await ctx.answerCbQuery();
    const text = `⚠️ <b>CRITICAL SECURITY ALERT</b>\n\n• <b>Official Bot Only:</b> Always conduct exchanges inside: @EliteCoinSwapBot.\n• <b>No Direct Messages:</b> Our admins will <b>NEVER</b> message you first in private asking for money.\n• <b>Scam Protection:</b> If someone claims to be from EliteCoinSwap over private chat, report and block them immediately.`;
    await ctx.editMessageText(text, { parse_mode: 'HTML', ...getBackToMenuKeyboard() });
  } catch (err) { console.error(err); }
});

bot.action('back_to_menu', async (ctx) => {
  try { await ctx.answerCbQuery();
    const welcomeText = `👋 <b>Welcome to EliteCoinSwap Support!</b>\n\nI am your automated digital assistant. Please select an option from the menu below to proceed:`;
    await ctx.editMessageText(welcomeText, { parse_mode: 'HTML', ...getMainMainMenuKeyboard() });
  } catch (err) { console.error(err); }
});

bot.action('start_ticket', async (ctx) => {
  try { await ctx.answerCbQuery();
    const chatId = ctx.chat.id;
    if (userSessions[chatId] && userSessions[chatId].step === 'active_chat') {
      return sendTicketLockWarning(ctx);
    }
    userSessions[chatId] = { step: 'ask_name', name: '', phone: '', issue: '', threadId: null };
    return ctx.replyWithHTML('📝 <b>Excellent. Let\'s gather your details.</b>\n\nPlease enter your <b>Full Name</b>:');
  } catch (err) { console.error(err); }
});

// ৫. মেসেজ রাউটিং ইঞ্জিন
bot.on('message', async (ctx) => {
  const chatId = ctx.chat.id;

  // 🔴 অ্যাডমিন গ্রুপ চ্যাট রাউটিং (গ্রুপের ভেতর সাধারণ মেসেজ সরাসরি ইউজারের ইনবক্সে যাবে)
  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
    const threadId = ctx.message.message_thread_id;
    if (!threadId) return; 

    const targetUserId = topicToUserMap[threadId];
    if (!targetUserId) return; 

    if (ctx.message.text && ctx.message.text.startsWith('/close')) return; 

    try {
      if (ctx.message.text) {
        await ctx.telegram.sendMessage(targetUserId, `🧑‍💻 <b>Agent:</b> ${ctx.message.text}`, { parse_mode: 'HTML' });
      } else if (ctx.message.photo) {
        const photoId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
        await ctx.telegram.sendPhoto(targetUserId, photoId, { caption: `🧑‍💻 <b>Agent:</b> ${ctx.message.caption || ''}`, parse_mode: 'HTML' });
      } else if (ctx.message.document) {
        await ctx.telegram.sendDocument(targetUserId, ctx.message.document.file_id, { caption: `🧑‍💻 <b>Agent:</b> ${ctx.message.caption || ''}`, parse_mode: 'HTML' });
      }
    } catch (err) {
      ctx.reply('❌ Failed to send message. Customer might have blocked the bot.');
    }
    return;
  }

  // 🔵 কাস্টমার ইনবক্স চ্যাট রাউটিং
  const session = userSessions[chatId] || { step: 'idle' };

  // চ্যাট একটিভ থাকলে কাস্টমারের মেসেজ সরাসরি গ্রুপ টপিকে ফরওয়ার্ড হবে
  if (session.step === 'active_chat') {
    if (ctx.message.text && ctx.message.text.startsWith('/close')) return; // ইগনোর ক্লোজ কমান্ড হ্যান্ডলিং
    try {
      if (ctx.message.text) {
        await ctx.telegram.sendMessage(ADMIN_GROUP_ID, `👤 <b>Customer:</b> ${ctx.message.text}`, { message_thread_id: session.threadId, parse_mode: 'HTML' });
      } else if (ctx.message.photo) {
        const photoId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
        await ctx.telegram.sendPhoto(ADMIN_GROUP_ID, photoId, { caption: `👤 <b>Customer:</b> ${ctx.message.caption || ''}`, message_thread_id: session.threadId, parse_mode: 'HTML' });
      } else if (ctx.message.document) {
        await ctx.telegram.sendDocument(ADMIN_GROUP_ID, ctx.message.document.file_id, { caption: `👤 <b>Customer:</b> ${ctx.message.caption || ''}`, message_thread_id: session.threadId, parse_mode: 'HTML' });
      }
    } catch (e) {
      ctx.reply('⚠️ Error connecting to support staff. Please wait.');
    }
    return;
  }

  // ফরম ফিলআপ উইজার্ড স্টেপস
  if (session.step === 'ask_name') {
    session.name = ctx.message.text;
    session.step = 'ask_phone';
    return ctx.replyWithHTML('📞 <b>Thank you. Now please enter your active Phone Number:</b>');
  } 
  
  if (session.step === 'ask_phone') {
    session.phone = ctx.message.text;
    session.step = 'ask_issue';
    return ctx.replyWithHTML('🛠️ <b>Finally, please describe your Problem / Order Details in full detail:</b>');
  } 
  
  if (session.step === 'ask_issue') {
    session.issue = ctx.message.text;

    await ctx.replyWithHTML(
      `✅ <b>Your ticket has been created successfully!</b>\n\n` +
      `An agent will review your case and respond to you directly inside this chat shortly. Please wait patiently.\n\n` +
      `💡 <i>Tip: You can close this ticket at any time by typing <b>/close</b>.</i>`
    );

    try {
      const topicTitle = `🎫 ${session.name}`;
      
      const topicResult = await ctx.telegram.callApi('createForumTopic', { chat_id: ADMIN_GROUP_ID, name: topicTitle });
      const assignedThreadId = topicResult.message_thread_id;

      const ticketCard = `🎫 <b>NEW SUPPORT TICKET OPENED</b>\n` +
                         `───────────────────\n` +
                         `👤 <b>Client Name:</b> ${session.name}\n` +
                         `📞 <b>Phone/Contact:</b> ${session.phone}\n` +
                         `🆔 <b>User ID:</b> ${chatId}\n` +
                         `📝 <b>Issue Details:</b> ${session.issue}\n` +
                         `───────────────────\n` +
                         `💬 <i>Just type normally in this topic to chat with the client.</i>\n` +
                         `🔒 <i>Type /close to end this session.</i>`;

      await ctx.telegram.sendMessage(ADMIN_GROUP_ID, ticketCard, { message_thread_id: assignedThreadId, parse_mode: 'HTML' });

      // সেশন এবং ম্যাপ লক
      userSessions[chatId] = { step: 'active_chat', threadId: assignedThreadId };
      topicToUserMap[assignedThreadId] = chatId; 

    } catch (error) {
      console.error(error);
      ctx.reply('❌ Error generating ticket thread. Contact admin.');
    }
    return;
  }

  // ইডল মোডে মেসেজ দিলে
  if (session.step === 'idle') {
    // যদি কাস্টমার কোনো একটিভ চ্যাট ছাড়া মেইন কিবোর্ডের কমান্ডের বাইরে টেক্সট মেসেজ দেয়
    return ctx.replyWithHTML('⚠️ <b>Invalid Action:</b> Please click on the menu buttons above or type <b>/start</b> to use the support system.');
  }
});

module.exports = async (req, res) => {
  if (req.method === 'POST') {
    try { await bot.handleUpdate(req.body, res); } catch (err) { res.status(500).send("Error"); }
  } else {
    res.status(200).send('Bot Running');
  }
};