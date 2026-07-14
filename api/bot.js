const { Telegraf } = require('telegraf');

const BOT_TOKEN = process.env.BOT_TOKEN; 
const ADMIN_GROUP_ID = process.env.ADMIN_GROUP_ID;

const bot = new Telegraf(BOT_TOKEN);

// ইন-মেমোরি সেশন (শুধু রানিং ফর্ম ফিলআপের স্টেপ ট্র্যাক করার জন্য)
const userSessions = {};

// ১. স্টার্ট মেসেজ ও মেইন মেনু
bot.start((ctx) => {
  const chatId = ctx.chat.id;
  userSessions[chatId] = { step: 'idle' }; 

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

// ইনলাইন বাটন হ্যান্ডলারস
bot.action('rates_fees', (ctx) => {
  ctx.answerCbQuery();
  return ctx.reply(`📊 **Exchange Rates & Fees Info**\n\nOur live exchange rates are automatically updated inside the main bot.\n\n────────────────\n❌ Still having issues?`, {
    reply_markup: { inline_keyboard: [[{ text: '🧑‍💻 Talk to Agent (Create Ticket)', callback_data: 'start_ticket' }]] }
  });
});

bot.action('delayed_tx', (ctx) => {
  ctx.answerCbQuery();
  return ctx.reply(`⏳ **Delayed or Pending Exchange Guide**\n\nMost exchange requests are processed within 5 to 30 minutes.\n\n💡 **What to do:** Please wait at least 30 minutes.\n\n────────────────\n❌ Still having issues after 30 minutes?`, {
    reply_markup: { inline_keyboard: [[{ text: '🧑‍💻 Talk to Agent (Create Ticket)', callback_data: 'start_ticket' }]] }
  });
});

bot.action('other_issues', (ctx) => {
  ctx.answerCbQuery();
  return ctx.reply(`❓ **Other Common Issues**\n\nIf you have provided a wrong wallet address or faced any technical glitch, our team can manually fix it.\n\n────────────────\n❌ Need manual assistance?`, {
    reply_markup: { inline_keyboard: [[{ text: '🧑‍💻 Talk to Agent (Create Ticket)', callback_data: 'start_ticket' }]] }
  });
});

// ২. টিকিট তৈরির রিকোয়েস্ট
bot.action('start_ticket', async (ctx) => {
  ctx.answerCbQuery();
  const chatId = ctx.chat.id;

  // ইউজার অলরেডি কোনো টিকিট ওপেন রেখেছে কিনা তা চেক করার জন্য টেলিগ্রাম ডেসক্রিপশন হ্যাক ব্যবহার করব না, সরাসরি ফর্ম শুরু করব।
  // তবে ফর্ম চলাকালীন ডুপ্লিকেট লক:
  userSessions[chatId] = { step: 'ask_name', name: '', phone: '', issue: '' };
  return ctx.reply('📝 Please enter your **Full Name**:');
});

// /close কমান্ড হ্যান্ডলার (গ্রুপে অ্যাডমিন এটি ব্যবহার করবে)
bot.command('close', async (ctx) => {
  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
    const threadId = ctx.message.message_thread_id;
    if (!threadId) return;

    try {
      // টপিকের তথ্য থেকে ইউজারের আইডি বের করা
      const forumInfo = await ctx.telegram.callApi('getForumTopicIconStickers', {}); // Dummy call to keep types safe
      // অ্যাডমিন যখন ক্লোজ করবে, আমরা টপিকের নাম পরিবর্তন করে দেব যাতে বোঝা যায় এটি ক্লোজড
      await ctx.telegram.callApi('editForumTopic', {
        chat_id: ADMIN_GROUP_ID,
        message_thread_id: threadId,
        name: `❌ CLOSED TICKET`
      });

      // টপিকটি ক্লোজ করে দেওয়া
      await ctx.telegram.callApi('closeForumTopic', {
        chat_id: ADMIN_GROUP_ID,
        message_thread_id: threadId
      });

      return ctx.reply('✅ This ticket has been marked as CLOSED.');
    } catch (e) {
      console.log(e);
    }
  } else {
    // ইউজার যদি নিজে ক্লোজ করতে চায়
    ctx.reply('⚠️ Only support agents can close an active ticket from the admin panel.');
  }
});

// ৩. অল মেসেজ হ্যান্ডলার (সবচেয়ে গুরুত্বপূর্ণ অংশ)
bot.on('message', async (ctx) => {
  const chatId = ctx.chat.id;

  // 🔴 পার্ট এ: অ্যাডমিন যখন গ্রুপ টপিক থেকে রিপ্লাই দেবে
  if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
    const threadId = ctx.message.message_thread_id;
    
    // যদি কোনো নির্দিষ্ট টপিকের ভেতরে মেসেজ পাঠানো হয় এবং সেটি কোনো বটের মেসেজের রিপ্লাই হয়
    if (threadId && ctx.message.reply_to_message) {
      const replyText = ctx.message.reply_to_message.text || "";
      
      // আমরা আগের পাঠানো টিকিট ডিটেইলস থেকে "User ID: 123456" লেখাটি থেকে আইডিটি খুঁজে বের করব
      const match = replyText.match(/User ID:\s*(\d+)/);
      if (match && match[1]) {
        const targetUserId = match[1];
        
        // অ্যাডমিনের মেসেজটি টেক্সট, ফটো বা ডকুমেন্ট যাই হোক তা ইউজারের কাছে পাঠানো
        try {
          if (ctx.message.text) {
            await ctx.telegram.sendMessage(targetUserId, `🧑‍💻 **Agent:** ${ctx.message.text}`);
          } else if (ctx.message.photo) {
            await ctx.telegram.sendPhoto(targetUserId, ctx.message.photo[ctx.message.photo.length - 1].file_id, { caption: `🧑‍💻 **Agent:** ${ctx.message.caption || ''}` });
          } else if (ctx.message.document) {
            await ctx.telegram.sendDocument(targetUserId, ctx.message.document.file_id, { caption: `🧑‍💻 **Agent:** ${ctx.message.caption || ''}` });
          }
        } catch (err) {
          ctx.reply('❌ Failed to send message. User might have blocked the bot.');
        }
      }
    }
    return;
  }

  // 🔵 পার্ট বি: ইউজার যখন বটের ইনবক্সে মেসেজ পাঠাবে
  const session = userSessions[chatId] || { step: 'idle' };

  // যদি অলরেডি একটি টিকিট ওপেন থাকে এবং ইউজার কোনো এজেন্টের সাথে কথা বলতে চায় (ফর্মের বাইরে সাধারণ মেসেজ)
  if (session.step === 'active_chat') {
    // ইউজারের মেসেজটি সরাসরি তার জন্য খোলা গ্রুপ টপিকে ফরোয়ার্ড হবে
    try {
      await ctx.telegram.sendMessage(ADMIN_GROUP_ID, `👤 **Customer:** ${ctx.message.text}`, {
        message_thread_id: session.threadId
      });
    } catch (e) {
      ctx.reply('⚠️ Direct chat forwarding is active, but we couldn\'t reach the agent topic.');
    }
    return;
  }

  // টিকিট তৈরির ফর্ম স্টেপস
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

    ctx.reply('✅ Your ticket has been created successfully! Please wait, an agent will review your issue and reply here.');

    try {
      const topicTitle = `🎟️ ${session.name}`;
      
      // গ্রুপে টপিক তৈরি
      const topic = await ctx.telegram.callApi('createForumTopic', {
        chat_id: ADMIN_GROUP_ID,
        name: topicTitle
      });

      const threadId = topic.message_thread_id;

      // গ্রুপ টপিকে মেইন টিকিট ফরম্যাট পাঠানো (এর ভেতরের User ID লেখাটি দেখেই বট পরে রিপ্লাই চ্যাট চিলবে)
      await ctx.telegram.sendMessage(ADMIN_GROUP_ID, 
        `🎫 **New Support Ticket Created**\n\n` +
        `👤 **Name:** ${session.name}\n` +
        `📞 **Phone:** ${session.phone}\n` +
        `🆔 **User ID:** ${chatId}\n` +
        `📝 **Issue:** ${session.issue}\n\n` +
        `💡 *Reply to this message to chat with customer.*\n` +
        `🔒 *Use /close command inside this topic to finish.*`,
        { message_thread_id: threadId }
      );

      // সেশন আপডেট: চ্যাট লাইভ মোডে চলে গেল
      userSessions[chatId] = { step: 'active_chat', threadId: threadId };

    } catch (error) {
      console.error(error);
      ctx.reply('❌ Something went wrong while connecting to the admin group.');
    }
    return;
  }

  // যদি ইউজার এমনিতেই কোনো টেক্সট পাঠায় (মেনুর বাইরে)
  if (session.step === 'idle') {
    return ctx.reply('⚠️ Please use the buttons below or type /start to view options.');
  }
});

module.exports = async (req, res) => {
  if (req.method === 'POST') {
    await bot.handleUpdate(req.body, res);
  } else {
    res.status(200).send('Bot Status: Active');
  }
};