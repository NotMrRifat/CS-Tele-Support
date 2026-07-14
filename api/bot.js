/**
 * EliteCoinSwap Support & Live Chat Ticketing Bot
 * Fully Automated & Optimized for Vercel Serverless (Webhook Mode)
 * No Database Required - Built with Advanced Session Logic & Context Parsing
 */

const { Telegraf } = require('telegraf');

const BOT_TOKEN = process.env.BOT_TOKEN; 
const ADMIN_GROUP_ID = process.env.ADMIN_GROUP_ID;

if (!BOT_TOKEN || !ADMIN_GROUP_ID) {
  console.error("CRITICAL ERROR: BOT_TOKEN or ADMIN_GROUP_ID is missing in Environment Variables!");
}

const bot = new Telegraf(BOT_TOKEN);

// ইন-মেমোরি সেশন ম্যানেজার (Serverless ফ্রেন্ডলি রানটাইম ট্র্যাকিং)
// সেশনের স্টেটসমূহ: 'idle' | 'ask_name' | 'ask_phone' | 'ask_issue' | 'active_chat'
const userSessions = {};

// কমন ইনলাইন কিবোর্ড জেনারেটর (মেইন মেনু)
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

// কমন ব্যাক টু মেনু বাটন
const getBackToMenuKeyboard = () => ({
  reply_markup: {
    inline_keyboard: [
      [{ text: '🔙 Back to Main Menu', callback_data: 'back_to_menu' }]
    ]
  }
});

// ১. স্টার্ট কমান্ড হ্যান্ডলার
bot.start(async (ctx) => {
  const chatId = ctx.chat.id;
  
  // যদি অলরেডি অ্যাক্টিভ চ্যাট সেশনে থাকে, তাকে মেইন মেনু দেওয়া যাবে না
  if (userSessions[chatId] && userSessions[chatId].step === 'active_chat') {
    return ctx.reply('⚠️ You have an active support ticket open. Please send your messages here, and our agents will respond.');
  }

  // সেশন ইনিশিয়ালাইজ/রিসেট
  userSessions[chatId] = { step: 'idle', name: '', phone: '', issue: '', threadId: null };

  const welcomeText = `👋 **Welcome to EliteCoinSwap Support!**\n\n` +
                      `I am your automated digital assistant. If you have questions about your BDT 🔄 USDT / Crypto exchanges, or need assistance with an ongoing transaction, please select an option from the menu below:`;

  return ctx.replyWithMarkdown(welcomeText, getMainMainMenuKeyboard());
});

// ২. ইনলাইন বাটন ক্যাটাগরি হ্যান্ডলারস (অটোমেটেড FAQ রেসপন্স)
bot.action('menu_rates', async (ctx) => {
  try {
    await ctx.answerCbQuery();
    const text = `📊 **EliteCoinSwap Live Rates & Fees**\n\n` +
                 `• **Rates:** Our exchange rates are dynamically linked with the global market and updated every minute.\n` +
                 `• **Fees:** All network fees (Gas fees, Tx fees) and processing charges are already included in the final amount shown in the main bot.\n\n` +
                 `💡 _To view live rates right now, please use our main operational bot: @EliteCoinSwapBot_`;
    await ctx.editMessageText(text, { parse_mode: 'Markdown', ...getBackToMenuKeyboard() });
  } catch (err) { console.error(err); }
});

bot.action('menu_delayed', async (ctx) => {
  try {
    await ctx.answerCbQuery();
    const text = `⏳ **Delayed or Pending Exchange Guide**\n\n` +
                 `95% of transactions are automatically completed within **5 to 30 minutes**. If your order is pending, it could be due to:\n\n` +
                 `1️⃣ Manual verification times of mobile banking networks (Bkash/Nagad/Rocket).\n` +
                 `2️⃣ High blockchain network congestion (especially for BTC, ETH, USDT-ERC20).\n\n` +
                 `💡 **Action Required:** Please wait at least **30 minutes** from your payment initiation. If it still hasn't arrived, proceed to create a support ticket.`;
    await ctx.editMessageText(text, { parse_mode: 'Markdown', ...getBackToMenuKeyboard() });
  } catch (err) { console.error(err); }
});

bot.action('menu_security', async (ctx) => {
  try {
    await ctx.answerCbQuery();
    const text = `⚠️ **CRITICAL SECURITY ALERT**\n\n` +
                 `• **Official Bot Only:** Always conduct exchanges inside: @EliteCoinSwapBot.\n` +
                 `• **No Direct Messages:** Our admins, agents, or support staff will **NEVER** message you first in private asking for money, passwords, or OTPs.\n` +
                 `• **Scam Protection:** If someone claims to be from EliteCoinSwap and offers direct wallet transfers over private chat, report and block them immediately.`;
    await ctx.editMessageText(text, { parse_mode: 'Markdown', ...getBackToMenuKeyboard() });
  } catch (err) { console.error(err); }
});

bot.action('back_to_menu', async (ctx) => {
  try {
    await ctx.answerCbQuery();
    const welcomeText = `👋 **Welcome to EliteCoinSwap Support!**\n\nI am your automated digital assistant. Please select an option from the menu below to proceed:`;
    await ctx.editMessageText(welcomeText, { parse_mode: 'Markdown', ...getMainMainMenuKeyboard() });
  } catch (err) { console.error(err); }
});

// ৩. টিকেট ফ্লো প্রসেসিং (টিকিট ডুপ্লিকেট লক ফিচারসহ)
bot.action('start_ticket', async (ctx) => {
  try {
    await ctx.answerCbQuery();
    const chatId = ctx.chat.id;

    // সিকিউরিটি লক: অলরেডি টিকিট ওপেন থাকলে নতুন টিকিট করতে দেবে না
    if (userSessions[chatId] && userSessions[chatId].step === 'active_chat') {
      return ctx.reply('⚠️ System Lock: You already have an active ticket open! Please just type your query here to chat with agents.');
    }

    // ফর্ম সেশন শুরু
    userSessions[chatId] = { step: 'ask_name', name: '', phone: '', issue: '', threadId: null };
    return ctx.replyWithMarkdown('📝 Excellent. Let\'s gather details.\n\nPlease enter your **Full Name**:');
  } catch (err) { console.error(err); }
});

// ৪. ক্লোজ কমান্ড হ্যান্ডলার (/close) - শুধুমাত্র ফোরাম টপিকের ভেতর কাজ করবে
bot.command('close', async (ctx) => {
  // চেক করা যে মেসেজটি গ্রুপ/সুপারগ্রুপ থেকে এসেছে কিনা
  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
    const threadId = ctx.message.message_thread_id;
    if (!threadId) return;

    try {
      // টিকিট ক্লোজ করার প্রফেশনাল নোটিফিকেশন গ্রুপে পাঠানো
      await ctx.replyWithMarkdown('🔒 **Ticket closing process initiated...**');

      // ফোরাম টপিকের নাম পরিবর্তন করে CLOSED মার্ক করা
      await ctx.telegram.callApi('editForumTopic', {
        chat_id: ADMIN_GROUP_ID,
        message_thread_id: threadId,
        name: `❌ CLOSED TICKET`
      });

      // ফোরাম টপিকটি পুরোপুরি লক/ক্লোজ করে দেওয়া
      await ctx.telegram.callApi('closeForumTopic', {
        chat_id: ADMIN_GROUP_ID,
        message_thread_id: threadId
      });

      // এই টপিকের সাথে অ্যাসোসিয়েটেড ইউজার আইডিটি খুঁজে বের করে তার সেশন রিলিজ (Idle) করে দেওয়া
      // (অ্যাডমিন গ্রুপে আগের মেসেজ হিস্ট্রি পার্স করে ইউজারকে নোটিফাই করা)
      if (ctx.message.reply_to_message) {
        const replyText = ctx.message.reply_to_message.text || "";
        const match = replyText.match(/User ID:\s*(\d+)/);
        if (match && match[1]) {
          const targetUserId = match[1];
          userSessions[targetUserId] = { step: 'idle', name: '', phone: '', issue: '', threadId: null };
          await ctx.telegram.sendMessage(targetUserId, `✅ **Your support ticket has been closed by the agent.**\n\nThank you for choosing EliteCoinSwap! If you face any new issues, type /start to open a new ticket.`);
        }
      }
    } catch (e) {
      console.error("Failed to cleanly close forum topic:", e);
      ctx.reply('❌ Error closing the ticket. Ensure bot has Full Admin Rights in this group.');
    }
  } else {
    ctx.reply('⚠️ Access Denied: Only authorized support agents can close tickets from the admin group.');
  }
});

// ৫. কেন্দ্রীয় মেসেজ রাউটার (কাস্টমার ইনপুট ও অ্যাডমিন রিপ্লাই হ্যান্ডলিং)
bot.on('message', async (ctx) => {
  const chatId = ctx.chat.id;

  // 🔴 ক্যাটাগরি A: অ্যাডমিন যখন ফোরাম টপিকের ভেতর থেকে মেসেজ রি-ডাইরেক্ট করবে
  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
    const threadId = ctx.message.message_thread_id;
    
    // যদি নির্দিষ্ট সাব-টপিক থাকে এবং কোনো মেসেজের রিপ্লাই দেওয়া হয়
    if (threadId && ctx.message.reply_to_message) {
      const parentMessageText = ctx.message.reply_to_message.text || "";
      
      // টিকিট জেনারেশন কার্ড মেসেজ থেকে রেগুলার এক্সপ্রেশন দিয়ে User ID এক্সট্র্যাক্ট করা
      const match = parentMessageText.match(/User ID:\s*(\d+)/);
      if (match && match[1]) {
        const targetUserId = match[1];
        
        try {
          // অ্যাডমিনের পাঠানো মেসেজের টাইপ অবজেক্ট অনুযায়ী ইউজারের ইনবক্সে পুশ করা
          if (ctx.message.text) {
            if (ctx.message.text.startsWith('/close')) return; // ইগনোর ক্লোজ কমান্ড
            await ctx.telegram.sendMessage(targetUserId, `🧑‍💻 **EliteCoinSwap Agent:**\n\n${ctx.message.text}`);
          } else if (ctx.message.photo) {
            const highResPhotoId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
            await ctx.telegram.sendPhoto(targetUserId, highResPhotoId, { caption: `🧑‍💻 **EliteCoinSwap Agent:**\n\n${ctx.message.caption || ''}` });
          } else if (ctx.message.document) {
            await ctx.telegram.sendDocument(targetUserId, ctx.message.document.file_id, { caption: `🧑‍💻 **EliteCoinSwap Agent:**\n\n${ctx.message.caption || ''}` });
          }
        } catch (err) {
          ctx.reply('❌ Communication Error: Could not send message to user. They might have blocked the bot.');
        }
      }
    }
    return;
  }

  // 🔵 ক্যাটাগরি B: ইউজার যখন তার ব্যক্তিগত চ্যাট ইনবক্স থেকে রেসপন্স করবে
  const session = userSessions[chatId] || { step: 'idle' };

  // ফিচার ১: লাইভ চ্যাট একটিভ থাকা অবস্থায় মেসেজ ফরোয়ার্ডিং লুপ
  if (session.step === 'active_chat') {
    try {
      // ইউজারের মেসেজটি (টেক্সট/মিডিয়া) সরাসরি তার নির্দিষ্ট গ্রুপ ফোরাম টপিকে পুশ করা
      if (ctx.message.text) {
        await ctx.telegram.sendMessage(ADMIN_GROUP_ID, `👤 **Customer:** ${ctx.message.text}`, { message_thread_id: session.threadId });
      } else if (ctx.message.photo) {
        const photoId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
        await ctx.telegram.sendPhoto(ADMIN_GROUP_ID, photoId, { caption: `👤 **Customer:** ${ctx.message.caption || ''}`, message_thread_id: session.threadId });
      } else if (ctx.message.document) {
        await ctx.telegram.sendDocument(ADMIN_GROUP_ID, ctx.message.document.file_id, { caption: `👤 **Customer:** ${ctx.message.caption || ''}`, message_thread_id: session.threadId });
      }
    } catch (e) {
      ctx.reply('⚠️ Error forwarding message to support staff. Please wait.');
    }
    return;
  }

  // ফিচার ২: কাস্টম টিকিট ডেটা-কালেকশন ফর্ম উইজার্ড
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

    // ইউজারকে টিকিট কনফার্মেশন মেসেজ প্রদান
    await ctx.replyWithMarkdown('✅ **Your ticket has been created successfully!**\n\nAn EliteCoinSwap agent will review your case and respond to you directly inside this chat shortly. Please do not flood the chat.');

    try {
      // ইউজারের নাম দিয়ে প্রফেশনাল টপিক টাইটেল তৈরি
      const topicTitle = `🎫 ${session.name}`;
      
      // ১. অ্যাডমিন ফোরাম গ্রুপে কাস্টম টপিক ক্রিয়েট করা
      const topicResult = await ctx.telegram.callApi('createForumTopic', {
        chat_id: ADMIN_GROUP_ID,
        name: topicTitle
      });

      const assignedThreadId = topicResult.message_thread_id;

      // ২. নতুন তৈরি হওয়া ডেডিকেটেড টপিকে টিকিট ইনফো কার্ড সেন্ড করা
      const ticketCard = `🎫 **NEW SUPPORT TICKET OPENED**\n` +
                         `───────────────────\n` +
                         `👤 **Client Name:** ${session.name}\n` +
                         `📞 **Phone/Contact:** ${session.phone}\n` +
                         `🆔 **User ID:** ${chatId}\n` +
                         `🔗 **Username:** @${ctx.from.username || 'None'}\n` +
                         `📝 **Issue Details:** ${session.issue}\n` +
                         `───────────────────\n` +
                         `💡 _Action: Reply directly to this card to text back the client._\n` +
                         `🔒 _Resolve: Type /close inside this topic to end the session._`;

      await ctx.telegram.sendMessage(ADMIN_GROUP_ID, ticketCard, { message_thread_id: assignedThreadId });

      // ৩. ইউজারের সেশনকে একটিভ লাইভ চ্যাটে কনভার্ট এবং লক করে রাখা
      userSessions[chatId] = { step: 'active_chat', threadId: assignedThreadId };

    } catch (error) {
      console.error("Critical error inside ticket dispatching:", error);
      ctx.reply('❌ Core Error: Failed to open thread in Admin Group. Please check bot permissions.');
    }
    return;
  }

  // ইডল (Idle) মোডে জেনারেল ইনপুট রেস্ট্রিকশন
  if (session.step === 'idle') {
    return ctx.replyWithMarkdown('⚠️ Please click on the menu buttons or type /start to use the support system.');
  }
});

// Vercel Serverless Function Wrapper এক্সপোর্ট
module.exports = async (req, res) => {
  if (req.method === 'POST') {
    try {
      await bot.handleUpdate(req.body, res);
    } catch (err) {
      console.error("Webhook Update Handling Error:", err);
      res.status(500).send("Internal Server Error");
    }
  } else {
    res.status(200).send('EliteCoinSwap Bot Engine: Running Successfully');
  }
};