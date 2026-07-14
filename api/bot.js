const { Telegraf, Sessions } = require('telegraf');

// এখানে আপনার বটের টোকেন এবং অ্যাডমিন গ্রুপের আইডি বসাবেন (অথবা Vercel Environment Variables এ সেট করবেন)
const BOT_TOKEN = process.env.BOT_TOKEN; 
const ADMIN_GROUP_ID = process.env.ADMIN_GROUP_ID; // Example: -100xxxxxxxxx

const bot = new Telegraf(BOT_TOKEN);

// সিম্পল সেশন স্টোরেজ (ইউজারের ফর্ম ইনপুট ট্র্যাক করার জন্য)
const userSessions = {};

// ১. স্টার্ট মেসেজ ও মেইন মেনু
bot.start((ctx) => {
  const chatId = ctx.chat.id;
  userSessions[chatId] = { step: 'idle' }; // সেশন রিসেট

  return ctx.reply(
    `👋 Welcome to EliteCoinSwap Support!\n\nI am your automated assistant. If you have questions about your BDT 🔄 USDT / Crypto exchanges, or need help with a transaction, please choose an option below to proceed:`,
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: '📊 Exchange Rates & Fees', callback_data: 'rates_fees' }],
          [{ text: '⏳ Delayed / Pending Exchange', callback_data: 'delayed_tx' }],
          [{ text: '❓ Other Common Issues', callback_data: 'other_issues' }]
        ]
      }
    }
  );
});

// ২. ইনলাইন বাটন হ্যান্ডলার (FAQ এবং গাইডলাইন)
bot.action('rates_fees', (ctx) => {
  ctx.answerCbQuery();
  return ctx.reply(
    `📊 **Exchange Rates & Fees Info**\n\nOur live exchange rates are automatically updated inside the main bot. We charge minimal processing fees which are already included in the final conversion amount.\n\n────────────────\n❌ Still having issues?\nClick below to contact our team.`,
    {
      reply_markup: {
        inline_keyboard: [[{ text: '🧑‍💻 Talk to Agent (Create Ticket)', callback_data: 'start_ticket' }]]
      }
    }
  );
});

bot.action('delayed_tx', (ctx) => {
  ctx.answerCbQuery();
  return ctx.reply(
    `⏳ **Delayed or Pending Exchange Guide**\n\nMost exchange requests are processed within 5 to 30 minutes. Delays can happen due to mobile banking verification or blockchain network congestion.\n\n💡 **What to do:** Please wait at least 30 minutes and check status in @EliteCoinSwapBot.\n\n────────────────\n❌ Still having issues after 30 minutes?`,
    {
      reply_markup: {
        inline_keyboard: [[{ text: '🧑‍💻 Talk to Agent (Create Ticket)', callback_data: 'start_ticket' }]]
      }
    }
  );
});

bot.action('other_issues', (ctx) => {
  ctx.answerCbQuery();
  return ctx.reply(
    `❓ **Other Common Issues**\n\nIf you have provided a wrong wallet address or faced any technical glitch inside the main bot, our team can manually fix it for you.\n\n────────────────\n❌ Need manual assistance?`,
    {
      reply_markup: {
        inline_keyboard: [[{ text: '🧑‍💻 Talk to Agent (Create Ticket)', callback_data: 'start_ticket' }]]
      }
    }
  );
});

// ৩. টিকিট তৈরির ফর্ম প্রসেস (নাম, নাম্বার ও সমস্যা সংগ্রহ)
bot.action('start_ticket', (ctx) => {
  ctx.answerCbQuery();
  const chatId = ctx.chat.id;
  userSessions[chatId] = { step: 'ask_name', name: '', phone: '', issue: '' };
  return ctx.reply('📝 Please enter your **Full Name**:');
});

// ইউজারের টেক্সট মেসেজ হ্যান্ডল করা (ফর্ম ইনপুট এবং টপিক চ্যাট)
bot.on('message', async (ctx) => {
  const chatId = ctx.chat.id;
  const session = userSessions[chatId];

  // যদি ইউজার গ্রুপে মেসেজ দেয় (অ্যাডমিন যখন রিপ্লাই দেবে)
  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
    // যদি অ্যাডমিন কোন টপিকে রিপ্লাই দেয়, তবে সেই মেসেজটি মেইন ইউজারের ইনবক্সে যাবে
    if (ctx.message.reply_to_message && ctx.message.message_thread_id) {
      // এখানে লজিক থাকবে টপিক আইডি থেকে ইউজারের চ্যাট আইডি খুঁজে বের করে মেসেজ ফরওয়ার্ড করার
    }
    return;
  }

  // ইউজার যদি বটের ইনবক্সে ফর্ম পূরণ করে
  if (session) {
    if (session.step === 'ask_name') {
      session.name = ctx.message.text;
      session.step = 'ask_phone';
      return ctx.reply('📞 Thank you. Now please enter your **Phone Number**:');
    } 
    
    if (session.step === 'ask_phone') {
      session.phone = ctx.message.text;
      session.step = 'ask_issue';
      return ctx.reply('🛠️ Please describe your **Problem/Issue** in detail:');
    } 
    
    if (session.step === 'ask_issue') {
      session.issue = ctx.message.text;
      session.step = 'idle'; // ফর্ম শেষ

      ctx.reply('✅ Your ticket has been created successfully! An agent will reply to you shortly.');

      // 🚀 অ্যাডমিন গ্রুপে স্বয়ংক্রিয়ভাবে আলাদা "Topic" তৈরি করা
      try {
        const topicTitle = `Ticket: ${session.name} (${ctx.from.username || chatId})`;
        
        // টেলিগ্রাম API দিয়ে নতুন ফোরাম টপিক তৈরি
        const topic = await ctx.telegram.callApi('createForumTopic', {
          chat_id: ADMIN_GROUP_ID,
          name: topicTitle
        });

        const threadId = topic.message_thread_id;

        // তৈরি হওয়া নির্দিষ্ট টপিকের ভেতরে টিকিট ডিটেইলস পাঠানো
        await ctx.telegram.sendMessage(ADMIN_GROUP_ID, 
          `🎫 **New Support Ticket Created**\n\n` +
          `👤 **Name:** ${session.name}\n` +
          `📞 **Phone:** ${session.phone}\n` +
          `🆔 **User ID:** ${chatId}\n` +
          `📝 **Issue:** ${session.issue}`,
          { message_thread_id: threadId }
        );

      } catch (error) {
        console.error('Failed to create topic or send message:', error);
      }
      return;
    }
  }
});

// Vercel Serverless Function Handler
module.exports = async (req, res) => {
  if (req.method === 'POST') {
    await bot.handleUpdate(req.body, res);
  } else {
    res.status(200).send('Bot is running securely via Webhook!');
  }
};