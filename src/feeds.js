// Contenus de l'accueil : jeux gratuits Epic, actus des jeux installés, promos de la liste
// de souhaits Steam. Tout est public (aucune connexion) et mis en cache sur le disque.
const fs = require('fs');
const path = require('path');
const { nativeImage, net } = require('electron');

const TTL = { epic: 3 * 3600, news: 2 * 3600, wishlist: 6 * 3600 };

class Feeds {
  constructor(file) {
    this.file = file;
    this.cache = {};
    try { this.cache = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
    this.palettes = new Map();
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.cache));
  }

  async cached(key, ttl, fn) {
    const now = Math.floor(Date.now() / 1000);
    const c = this.cache[key];
    if (c && now - c.at < ttl) return c.value;
    try {
      const value = await fn();
      this.cache[key] = { at: now, value };
      this.save();
      return value;
    } catch {
      return c ? c.value : null; // hors ligne : on garde la dernière version connue
    }
  }

  async json(url) {
    const r = await net.fetch(url, { headers: { 'Accept-Language': 'fr-FR,fr;q=0.9' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  epicFree() {
    return this.cached('epic', TTL.epic, async () => {
      const d = await this.json('https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=fr&country=FR&allowCountries=FR');
      const now = Date.now();
      const out = [];
      for (const x of d.data.Catalog.searchStore.elements) {
        const offers = (list) => (list || []).flatMap(o => o.promotionalOffers || []).filter(o => o.discountSetting?.discountPercentage === 0);
        const current = offers(x.promotions?.promotionalOffers).find(o => Date.parse(o.startDate) <= now && now < Date.parse(o.endDate));
        const upcoming = offers(x.promotions?.upcomingPromotionalOffers)[0];
        if (!current && !upcoming) continue;
        if (/^mystery game/i.test(x.title)) {
          out.push({ title: 'Jeu mystère', mystery: true, upcoming: true, start: upcoming?.startDate, end: upcoming?.endDate, image: null, url: 'https://store.epicgames.com/fr/free-games' });
          continue;
        }
        const img = (t) => x.keyImages?.find(k => k.type === t)?.url;
        const slug = x.catalogNs?.mappings?.find(m => m.pageType === 'productHome')?.pageSlug || x.productSlug || x.urlSlug;
        out.push({
          title: x.title,
          upcoming: !current,
          start: (current || upcoming).startDate,
          end: (current || upcoming).endDate,
          price: x.price?.totalPrice?.fmtPrice?.originalPrice || null,
          image: img('OfferImageWide') || img('DieselStoreFrontWide') || img('Thumbnail'),
          tall: img('OfferImageTall'),
          url: slug ? `https://store.epicgames.com/fr/p/${slug.replace(/\/home$/, '')}` : 'https://store.epicgames.com/fr/free-games',
        });
      }
      return out.sort((a, b) => a.upcoming - b.upcoming);
    });
  }

  // Actus officielles (annonces Steam) des jeux Steam installés ou joués récemment
  news(appids) {
    const key = 'news:' + appids.slice().sort().join(',');
    return this.cached(key, TTL.news, async () => {
      const all = await Promise.all(appids.map(async (id) => {
        try {
          const d = await this.json(`https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${id}&count=3&maxlength=260&feeds=steam_community_announcements`);
          return (d.appnews?.newsitems || []).map(n => ({
            appid: id,
            title: n.title,
            date: n.date,
            url: n.url,
            excerpt: n.contents.replace(/\{STEAM_CLAN_IMAGE\}[^\s]*/g, '').replace(/\[[^\]]+\]/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
            image: (/\{STEAM_CLAN_IMAGE\}([^\s"\]]+)/.exec(n.contents) || [])[1]
              ? 'https://clan.akamai.steamstatic.com/images/' + /\{STEAM_CLAN_IMAGE\}\/?([^\s"\]]+)/.exec(n.contents)[1]
              : null,
          }));
        } catch { return []; }
      }));
      return all.flat().sort((a, b) => b.date - a.date).slice(0, 12);
    });
  }

  // Promos sur la liste de souhaits Steam (si elle est publique)
  wishlist(steamid) {
    if (!steamid) return Promise.resolve({ items: [], private: false });
    return this.cached('wish:' + steamid, TTL.wishlist, async () => {
      const d = await this.json(`https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=${steamid}`);
      const ids = (d.response?.items || []).map(i => i.appid);
      if (!ids.length) return { items: [], private: !d.response?.items };
      const items = [];
      for (let i = 0; i < ids.length; i += 50) {
        const chunk = ids.slice(i, i + 50);
        const p = await this.json(`https://store.steampowered.com/api/appdetails?appids=${chunk.join(',')}&filters=price_overview&cc=fr`);
        for (const id of chunk) {
          const po = p[id]?.data?.price_overview;
          if (po && po.discount_percent > 0) items.push({ appid: id, discount: po.discount_percent, final: po.final_formatted, initial: po.initial_formatted });
        }
      }
      // Noms via la boutique, seulement pour les jeux en promo
      await Promise.all(items.map(async (it) => {
        try {
          const b = await this.json(`https://store.steampowered.com/api/appdetails?appids=${it.appid}&filters=basic&cc=fr`);
          it.title = b[it.appid]?.data?.name;
        } catch {}
        it.image = `https://shared.steamstatic.com/store_item_assets/steam/apps/${it.appid}/header.jpg`;
        it.url = `https://store.steampowered.com/app/${it.appid}`;
      }));
      return { items: items.sort((a, b) => b.discount - a.discount), private: false };
    });
  }

  // Couleur dominante d'une image (jaquette) pour teinter l'interface
  async palette(src) {
    if (!src) return null;
    if (this.palettes.has(src)) return this.palettes.get(src);
    let img;
    try {
      if (/^https?:/.test(src)) {
        const r = await net.fetch(src);
        if (!r.ok) throw new Error();
        img = nativeImage.createFromBuffer(Buffer.from(await r.arrayBuffer()));
      } else img = nativeImage.createFromPath(src);
    } catch { return null; }
    if (img.isEmpty()) return null;
    const small = img.resize({ width: 32, height: 48, quality: 'good' });
    const bmp = small.toBitmap(); // BGRA
    // On garde la couleur la plus saturée parmi les pixels assez lumineux : un accent, pas une moyenne grise
    const buckets = new Map();
    for (let i = 0; i < bmp.length; i += 4) {
      const b = bmp[i], g = bmp[i + 1], r = bmp[i + 2];
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const l = (max + min) / 510;
      const s = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));
      if (l < 0.2 || l > 0.85 || s < 0.35) continue;
      const key = `${r >> 5},${g >> 5},${b >> 5}`;
      const e = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0, s: 0 };
      e.n++; e.r += r; e.g += g; e.b += b; e.s += s;
      buckets.set(key, e);
    }
    let best = null;
    for (const e of buckets.values()) {
      const score = e.n * (e.s / e.n);
      if (!best || score > best.score) best = { score, r: e.r / e.n, g: e.g / e.n, b: e.b / e.n };
    }
    const color = best ? `rgb(${Math.round(best.r)}, ${Math.round(best.g)}, ${Math.round(best.b)})` : null;
    this.palettes.set(src, color);
    return color;
  }
}

module.exports = { Feeds };
