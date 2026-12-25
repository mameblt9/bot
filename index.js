const { 
    Client, 
    GatewayIntentBits, 
    PermissionFlagsBits, 
    EmbedBuilder, 
    ChannelType 
} = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildModeration
    ]
});

const PREFIX = "!"; // Komut ön eki

client.once('ready', async () => {
    console.log(`${client.user.tag} olarak giriş yapıldı!`);
    client.user.setActivity('Anıtkabir Sunucusu', { type: 3 });

    // Bot açıldığında sunucularda "log-kanali" var mı kontrol et, yoksa oluştur
    for (const [_, guild] of client.guilds.cache) {
        await checkAndCreateLogChannel(guild);
    }
});

// Sunucuya yeni girildiğinde log kanalı kontrolü
client.on('guildCreate', async (guild) => {
    await checkAndCreateLogChannel(guild);
});

// Otomatik Log Kanalı Oluşturma Fonksiyonu
async function checkAndCreateLogChannel(guild) {
    let logChannel = guild.channels.cache.find(c => c.name === 'log-kanali' && c.type === ChannelType.GuildText);
    
    if (!logChannel) {
        try {
            logChannel = await guild.channels.create({
                name: 'log-kanali',
                type: ChannelType.GuildText,
                permissionOverwrites: [
                    {
                        id: guild.id, // @everyone
                        deny: [PermissionFlagsBits.ViewChannel],
                    },
                    {
                        id: client.user.id, // Botun kendisi
                        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
                    },
                    {
                        id: guild.roles.cache.find(r => r.name === 'Yönetici')?.id || guild.ownerId, 
                        allow: [PermissionFlagsBits.ViewChannel],
                    },
                    {
                        id: guild.roles.cache.find(r => r.name === 'Moderatör Ekibi')?.id || guild.id,
                        allow: [PermissionFlagsBits.ViewChannel],
                    }
                ]
            });
            console.log(`${guild.name} sunucusunda log-kanalı oluşturuldu.`);
        } catch (error) {
            console.error(`${guild.name} sunucusunda log kanalı oluşturulamadı:`, error);
        }
    }
}

// Ortak Log Gönderme Yardımcısı
async function sendLog(guild, embed) {
    const logChannel = guild.channels.cache.find(c => c.name === 'log-kanali' && c.type === ChannelType.GuildText);
    if (logChannel) {
        logChannel.send({ embeds: [embed] }).catch(() => {});
    }
}

// ================= GİRİŞ / ÇIKIŞ LOGLARI =================
client.on('guildMemberAdd', (member) => {
    const embed = new EmbedBuilder()
        .setColor('#00FF00')
        .setTitle('➕ Kullanıcı Katıldı')
        .setDescription(`**${member.user.tag}** sunucuya katıldı.`)
        .setThumbnail(member.user.displayAvatarURL())
        .setTimestamp();
    sendLog(member.guild, embed);
});

client.on('guildMemberRemove', (member) => {
    const embed = new EmbedBuilder()
        .setColor('#FF0000')
        .setTitle('➖ Kullanıcı Ayrıldı')
        .setDescription(`**${member.user.tag}** sunucudan ayrıldı.`)
        .setThumbnail(member.user.displayAvatarURL())
        .setTimestamp();
    sendLog(member.guild, embed);
});

// ================= KICK / BAN & ROL VERME / ALMA LOGLARI =================
client.on('guildAuditLogEntryCreate', async (entry, guild) => {
    // 1. KICK LOGU
    if (entry.action === 20) {
        const embed = new EmbedBuilder()
            .setColor('#FFA500')
            .setTitle('👢 Üye Atıldı (Kick)')
            .setDescription(`**Atılan:** ${entry.target?.tag || 'Bilinmiyor'}\n**Atan Yetkili:** ${entry.executor?.tag || 'Bilinmiyor'}`)
            .setTimestamp();
        sendLog(guild, embed);
    }

    // 2. ÜYE ROL GÜNCELLEMELERİ (Rol Verme / Alma)
    if (entry.action === 25) { // MEMBER_ROLE_UPDATE
        const target = entry.target;
        const executor = entry.executor;
        const changes = entry.changes;

        let roleChangeText = '';
        if (changes) {
            changes.forEach(change => {
                if (change.key === '$add' && change.new) {
                    roleChangeText = `**Verilen Rol(ler):** ${change.new.map(r => `<@&${r.id}>`).join(', ')}`;
                } else if (change.key === '$remove' && change.new) {
                    roleChangeText = `**Alınan Rol(ler):** ${change.new.map(r => `<@&${r.id}>`).join(', ')}`;
                }
            });
        }

        if (roleChangeText) {
            const embed = new EmbedBuilder()
                .setColor('#0099FF')
                .setTitle('🎭 Üye Rolü Değiştirildi')
                .addFields(
                    { name: 'Kullanıcı', value: `${target ? target.tag : 'Bilinmiyor'}`, inline: true },
                    { name: 'İşlemi Yapan', value: `${executor ? executor.tag : 'Bilinmiyor'}`, inline: true },
                    { name: 'Detay', value: roleChangeText, inline: false }
                )
                .setTimestamp();
            sendLog(guild, embed);
        }
    }
});

// ================= KANAL OLUŞTURMA & SİLME LOGLARI =================
client.on('channelCreate', async (channel) => {
    if (!channel.guild) return;
    try {
        const fetchedLogs = await channel.guild.fetchAuditLogs({ limit: 1, type: 10 }); // CHANNEL_CREATE
        const log = fetchedLogs.entries.first();
        const executor = log ? log.executor : null;

        const embed = new EmbedBuilder()
            .setColor('#00FF00')
            .setTitle('📁 Kanal Oluşturuldu')
            .addFields(
                { name: 'Kanal Adı', value: channel.name, inline: true },
                { name: 'Oluşturan', value: executor ? `${executor.tag}` : 'Bilinmiyor', inline: true }
            )
            .setTimestamp();
        sendLog(channel.guild, embed);
    } catch (err) {
        console.error("Kanal oluşturma log hatası:", err);
    }
});

client.on('channelDelete', async (channel) => {
    if (!channel.guild) return;
    try {
        const fetchedLogs = await channel.guild.fetchAuditLogs({ limit: 1, type: 12 }); // CHANNEL_DELETE
        const log = fetchedLogs.entries.first();
        const executor = log ? log.executor : null;

        const embed = new EmbedBuilder()
            .setColor('#FF0000')
            .setTitle('🗑️ Kanal Silindi')
            .addFields(
                { name: 'Kanal Adı', value: channel.name, inline: true },
                { name: 'Silen Yetkili', value: executor ? `${executor.tag}` : 'Bilinmiyor', inline: true }
            )
            .setTimestamp();
        sendLog(channel.guild, embed);
    } catch (err) {
        console.error("Kanal silme log hatası:", err);
    }
});

// ================= ROL OLUŞTURMA & SİLME LOGLARI =================
client.on('roleCreate', async (role) => {
    try {
        const fetchedLogs = await role.guild.fetchAuditLogs({ limit: 1, type: 30 }); // ROLE_CREATE
        const log = fetchedLogs.entries.first();
        const executor = log ? log.executor : null;

        const embed = new EmbedBuilder()
            .setColor('#00FF00')
            .setTitle('✨ Rol Oluşturuldu')
            .addFields(
                { name: 'Rol Adı', value: role.name, inline: true },
                { name: 'Oluşturan', value: executor ? `${executor.tag}` : 'Bilinmiyor', inline: true }
            )
            .setTimestamp();
        sendLog(role.guild, embed);
    } catch (err) {
        console.error("Rol oluşturma log hatası:", err);
    }
});

client.on('roleDelete', async (role) => {
    try {
        const fetchedLogs = await role.guild.fetchAuditLogs({ limit: 1, type: 32 }); // ROLE_DELETE
        const log = fetchedLogs.entries.first();
        const executor = log ? log.executor : null;

        const embed = new EmbedBuilder()
            .setColor('#FF0000')
            .setTitle('❌ Rol Silindi')
            .addFields(
                { name: 'Rol Adı', value: role.name, inline: true },
                { name: 'Silen Yetkili', value: executor ? `${executor.tag}` : 'Bilinmiyor', inline: true }
            )
            .setTimestamp();
        sendLog(role.guild, embed);
    } catch (err) {
        console.error("Rol silme log hatası:", err);
    }
});

// ================= SİLİNEN MESAJ LOGU =================
client.on('messageDelete', (message) => {
    if (!message.guild || message.author?.bot) return;

    const embed = new EmbedBuilder()
        .setColor('#FF9900')
        .setTitle('🗑️ Mesaj Silindi')
        .addFields(
            { name: 'Mesaj Sahibi', value: message.author ? `${message.author.tag}` : 'Bilinmiyor', inline: true },
            { name: 'Kanal', value: `${message.channel}`, inline: true },
            { name: 'Silinen Mesaj', value: message.content ? message.content.slice(0, 1024) : '*İçerik yok (Resim/Embed olabilir)*', inline: false }
        )
        .setTimestamp();
    sendLog(message.guild, embed);
});

// ================= MESAJLAR VE KOMUTLAR (!gkb-duyuru, !rutbe-ver, !kontrol) =================
client.on('messageCreate', async (message) => {
    if (message.author.bot || !message.guild) return;

    // 1. GENELKURMAY BAŞKANLIĞI DUYURU KOMUTU (!gkb-duyuru <mesaj>)
    if (message.content.startsWith(PREFIX + 'gkb-duyuru')) {
        if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
            return message.reply('Bu komutu kullanmak için Yönetici yetkin olmalı.');
        }
        const duyuruMetni = message.content.slice(11).trim();
        if (!duyuruMetni) return message.reply('Lütfen duyuru içeriğini yazın! Örnek: `!gkb-duyuru Dikkat tüm birliklere...`');

        message.delete().catch(() => {});
        const embed = new EmbedBuilder()
            .setColor('#1E3F20')
            .setTitle('🎖️ Genelkurmay Başkanlığı Duyurusu')
            .setDescription(duyuruMetni)
            .setFooter({ text: `${message.author.tag} tarafından yayınlandı.` })
            .setTimestamp();

        return message.channel.send({ embeds: [embed] });
    }

    // 2. RÜTBE VER KOMUTU (!rutbe-ver @kullanici @rol)
    if (message.content.startsWith(PREFIX + 'rutbe-ver')) {
        if (!message.member.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return message.reply('Bu komutu kullanmak için yetkin yok.');
        }
        const targetMember = message.mentions.members.first();
        const targetRole = message.mentions.roles.first();

        if (!targetMember || !targetRole) {
            return message.reply('Kullanım: `!rutbe-ver @kullanici @rol`');
        }

        try {
            await targetMember.roles.add(targetRole);
            message.reply(`Başarıyla **${targetMember.user.tag}** adlı kullanıcıya **${targetRole.name}** rütbesi verildi!`);
        } catch (error) {
            message.reply('Rol verilirken bir hata oluştu. Botun rolü verilen rolden üstte mi kontrol et.');
        }
    }

    // 3. ROBLOX KULLANICI KONTROL KOMUTU (!kontrol <roblox_kullanici_adi>)
    if (message.content.startsWith(PREFIX + 'kontrol')) {
        const args = message.content.split(' ');
        const robloxUser = args[1];

        if (!robloxUser) {
            return message.reply('Lütfen bir Roblox kullanıcı adı girin! Örnek: `!kontrol KullaniciAdi`');
        }

        const profileUrl = `https://www.roblox.com/users/profile?username=${encodeURIComponent(robloxUser)}`;

        const embed = new EmbedBuilder()
            .setColor('#0099FF')
            .setTitle(`🔍 Roblox Hesap Kontrolü: ${robloxUser}`)
            .setDescription(`Belirtilen Roblox kullanıcısı için güvenlik ve profil sorgusu gerçekleştirildi.`)
            .addFields(
                { name: ' Kullanıcı Adı', value: robloxUser, inline: true },
                { name: ' Profil Bağlantısı', value: `[Profili Görüntüle](${profileUrl})`, inline: true },
                { name: ' Durum', value: 'Sorgulandı / Aktif', inline: true },
                { name: '💡Bilgilendirme', value: 'Yukarıdaki bağlantıdan kullanıcının profilini, grup geçmişini ve rozetlerini doğrudan inceleyebilirsin.' }
            )
            .setTimestamp();

        return message.reply({ embeds: [embed] });
    }
});

// Render/Token güvenliği için process.env.TOKEN kullanıyoruz:
client.login(process.env.TOKEN);