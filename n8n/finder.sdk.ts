import { workflow, node, trigger, sticky, newCredential, ifElse, merge, expr } from '@n8n/workflow-sdk';

const SB = 'https://wrasywunmrhhgwxcxngc.supabase.co/rest/v1';

const daily = trigger({
  type: 'n8n-nodes-base.scheduleTrigger',
  version: 1.4,
  config: {
    name: 'Every Day 07:00',
    parameters: { rule: { interval: [{ field: 'days', daysInterval: 1, triggerAtHour: 7, triggerAtMinute: 0 }] } },
    output: [{ timestamp: '2026-12-11T07:00:00+01:00' }]
  }
});

const manual = trigger({
  type: 'n8n-nodes-base.manualTrigger',
  version: 1,
  config: { name: 'Run Finder now', output: [{}] }
});

const settings = node({
  type: 'n8n-nodes-base.set',
  version: 3.4,
  config: {
    name: 'Finder Settings',
    parameters: {
      mode: 'manual',
      includeOtherFields: false,
      assignments: {
        assignments: [
          { id: 's0', name: 'taplineBase', value: 'https://api.tapline.sh', type: 'string' },
          { id: 's1', name: 'queriesPerNiche', value: 2, type: 'number' },
          { id: 's3', name: 'maxProfiles', value: 25, type: 'number' },
          { id: 's4', name: 'maxCommentCreators', value: 6, type: 'number' },
          { id: 's5', name: 'postsPerCreator', value: 2, type: 'number' },
          { id: 's7', name: 'minFollowers', value: 10000, type: 'number' },
          { id: 's8', name: 'maxFollowers', value: 300000, type: 'number' },
          { id: 's9', name: 'minEngagement', value: 1, type: 'number' },
          { id: 's11', name: 'reviewEngagement', value: 0.5, type: 'number' },
          { id: 's12', name: 'reviewMinComments', value: 15, type: 'number' },
          { id: 's13', name: 'maxDaysSincePost', value: 14, type: 'number' },
          { id: 's10', name: 'priceUsd', value: 97, type: 'number' }
        ]
      }
    },
    output: [{ taplineBase: 'https://api.tapline.sh', queriesPerNiche: 2, maxProfiles: 25, maxCommentCreators: 6, postsPerCreator: 2, minFollowers: 10000, maxFollowers: 300000, minEngagement: 1, reviewEngagement: 0.5, reviewMinComments: 15, maxDaysSincePost: 14, priceUsd: 97 }]
  }
});

const logStart = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.5,
  config: {
    name: 'Log Run Start',
    parameters: {
      method: 'POST',
      url: SB + '/agent_runs',
      authentication: 'predefinedCredentialType',
      nodeCredentialType: 'supabaseApi',
      sendHeaders: true,
      headerParameters: { parameters: [{ name: 'Prefer', value: 'return=representation' }] },
      sendBody: true,
      contentType: 'json',
      specifyBody: 'json',
      jsonBody: '{"agent":"finder","status":"running"}'
    },
    credentials: { supabaseApi: newCredential('Supabase creator-pipeline') },
    output: [{ id: 'run-uuid', agent: 'finder', status: 'running' }]
  }
});

const getNiches = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.5,
  config: {
    name: 'Get Active Niches',
    executeOnce: true,
    parameters: {
      method: 'GET',
      url: SB + '/niches?active=eq.true&select=id,name,search_queries,demand_keywords',
      authentication: 'predefinedCredentialType',
      nodeCredentialType: 'supabaseApi'
    },
    credentials: { supabaseApi: newCredential('Supabase creator-pipeline') },
    output: [{ id: 'niche-1', name: 'Japa & relocation', search_queries: ['nigerian in canada@ca'], demand_keywords: ['how do i'] }]
  }
});

const getKnown = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.5,
  config: {
    name: 'Get Known Creators',
    executeOnce: true,
    alwaysOutputData: true,
    parameters: {
      method: 'GET',
      url: SB + '/creators?select=handle&limit=10000',
      authentication: 'predefinedCredentialType',
      nodeCredentialType: 'supabaseApi'
    },
    credentials: { supabaseApi: newCredential('Supabase creator-pipeline') },
    output: [{ handle: 'someone' }]
  }
});

const buildSearches = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Pick Search Phrases',
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `const cfg = $('Finder Settings').first().json;
const niches = $('Get Active Niches').all().map(i => i.json).filter(n => n.id);
const out = [];
for (const n of niches) {
  const qs = [...(n.search_queries || [])].sort(() => Math.random() - 0.5).slice(0, cfg.queriesPerNiche);
  for (const raw of qs) {
    const [query, country] = String(raw).split('@');
    out.push({ json: { query: query.trim(), country: (country || 'us').trim().toLowerCase(), niche_id: n.id } });
  }
}
return out;`
    },
    output: [{ query: 'nigerian in canada', country: 'ca', niche_id: 'niche-1' }]
  }
});

const searchUsers = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.5,
  config: {
    name: 'Tapline Search Accounts',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'GET',
      url: expr("{{ $('Finder Settings').first().json.taplineBase }}/v1/instagram/search/users"),
      authentication: 'genericCredentialType',
      genericAuthType: 'httpTemplatedCustomAuth',
      sendQuery: true,
      specifyQuery: 'keypair',
      queryParameters: { parameters: [{ name: 'query', value: expr('{{ $json.query }}') }, { name: 'country', value: expr('{{ $json.country }}') }] },
      options: { batching: { batch: { batchSize: 2, batchInterval: 1000 } }, timeout: 60000 }
    },
    credentials: { httpTemplatedCustomAuth: newCredential('Tapline API key') },
    output: [{ users: [{ handle: 'creator_one', name: 'Creator One', biography: 'Nigerian in Canada', follower_count: 32000 }], query: 'nigerian in canada' }]
  }
});

const pickNew = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Pick New Creators',
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `const cfg = $('Finder Settings').first().json;
const searches = $('Pick Search Phrases').all().map(i => i.json);
const known = new Set($('Get Known Creators').all().map(i => (i.json.handle || '').toLowerCase()).filter(Boolean));
const seen = {};
let found = 0;
$input.all().forEach((it, idx) => {
  const body = it.json.body || it.json;
  const users = body.users || [];
  const nicheId = (searches[idx] || {}).niche_id || null;
  for (const u of users) {
    const h = String(u.handle || '').toLowerCase();
    if (!h) continue;
    found += 1;
    if (known.has(h) || seen[h]) continue;
    const f = u.follower_count;
    if (f != null && (f < cfg.minFollowers || f > cfg.maxFollowers)) continue;
    seen[h] = { handle: h, niche_id: nicheId, followers_hint: f == null ? -1 : f };
  }
});
const ranked = Object.values(seen).sort((a, b) => b.followers_hint - a.followers_hint).slice(0, cfg.maxProfiles);
if (!ranked.length) return [{ json: { none: true, accountsFound: found } }];
return ranked.map(r => ({ json: { ...r, accountsFound: found } }));`
    },
    output: [{ handle: 'creator_one', niche_id: 'niche-1', followers_hint: 32000, accountsFound: 40 }]
  }
});

const anyNew = ifElse({
  version: 2.2,
  config: {
    name: 'Any New Creators?',
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
        conditions: [{ leftValue: expr('{{ $json.handle }}'), operator: { type: 'string', operation: 'notEmpty', singleValue: true } }],
        combinator: 'and'
      }
    }
  }
});

const getProfiles = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.5,
  config: {
    name: 'Tapline Get Profile',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'GET',
      url: expr("{{ $('Finder Settings').first().json.taplineBase }}/v1/instagram/profile"),
      authentication: 'genericCredentialType',
      genericAuthType: 'httpTemplatedCustomAuth',
      sendQuery: true,
      specifyQuery: 'keypair',
      queryParameters: { parameters: [{ name: 'handle', value: expr('{{ $json.handle }}') }, { name: 'trim', value: 'true' }] },
      options: { batching: { batch: { batchSize: 3, batchInterval: 1000 } }, timeout: 60000 }
    },
    credentials: { httpTemplatedCustomAuth: newCredential('Tapline API key') },
    output: [{ profile: { handle: 'creator_one', name: 'Creator One', biography: 'Lagos | money tips', external_url: 'https://linktr.ee/creatorone', bio_links: [{ url: 'https://linktr.ee/creatorone' }], follower_count: 32000 }, recent_posts: { posts: [{ url: 'https://www.instagram.com/p/abc/', caption: { text: 'abeg' }, metrics: { like_count: 2400, comment_count: 120 }, taken_at: '2026-12-01T10:00:00.000Z' }] } }]
  }
});

const audit = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Audit Profiles',
    alwaysOutputData: true,
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `const cfg = $('Finder Settings').first().json;
const picks = $('Pick New Creators').all().map(i => i.json);
const nicheByUser = Object.fromEntries(picks.map(p => [p.handle, p.niche_id]));
const DIGITAL_STORE = /(selar\\.(co|com)|stan\\.store|gumroad|mainstack|payhip|kajabi|teachable|thinkific|podia|systeme\\.io|chariow|nestuge|learnworlds|skool\\.com|thecreatorshop)/i;
const MAYBE_STORE = /(shopify|myshopify|paystack\\.(shop|com)|flutterwave\\.(store|com)|paypal\\.me|selfany|koji|conectr\\.me|calendly|eventbrite|bit\\.ly|superprofile|topmate)/i;
const PRODUCT_WORDS = /(e-?book|masterclass|my course|\\/course|enrol|enroll|academy|cohort|bootcamp|grab my|buy my|get my guide|digital product|pre-?order my)/i;
const LINKPAGE = /(linktr\\.ee|beacons\\.ai|bio\\.link|linkin\\.bio|lnk\\.bio|taplink|campsite\\.bio|solo\\.to|msha\\.ke|snipfeed|komi\\.io|hoo\\.be|withkoji)/i;
const NG_PLACE = /(lagos|abuja|nigeria|naija|(^|[^a-z0-9])9ja|port ?harcourt|ibadan|enugu|owerri|kaduna|\\bkano\\b|benin city|asaba|\\buyo\\b|calabar|abeokuta|ilorin|\\bjos\\b|\\+234|₦|\\bnaira\\b|🇳🇬|,\\s*ng\\b)/i;
const NG_SLANG = /\\b(abeg|wahala|omo|oya|chai|jare|wetin|owambe|jollof|japa|danfo|abi|shey|sef|ehn|o jare|na so|una)\\b/i;
const FACELESS = /(\\bai\\b|a\\.i\\.|animation|animated|cartoon|stickman|\\bfilms?\\b|storyteller|story time|stories|skits? channel|memes?|compilation)/i;
const BRAND = /(welcome to|official (page|account)|\\bwe (are|make|sell|deliver)|our (store|products|brand)|shop now|order now|\\bltd\\b|limited|enterprises|\\bnews\\b|updates|\\bgist\\b|\\bblog\\b|\\btv\\b|media|magazine|association|network of|community for|directory)/i;
const EMAIL = /[\\w.+-]+@[\\w-]+\\.[\\w.]+/;
const LEAD_MAGNET = /(comment ["“']?[A-Z]{3,}["”']?\\b|free (money |)guide|free (e-?book|checklist|template|class|webinar|session)|join (my|our) (free )?(whatsapp|telegram|community)|dm me ["“']?[A-Z]{3,})/;
const DAY = 86400000;
const out = [];
for (const it of $input.all()) {
  const body = it.json.body || it.json;
  const p = body.profile;
  if (!p || !p.handle || p.is_private) continue;
  const handle = String(p.handle).toLowerCase();
  const followers = p.follower_count || 0;
  const byId = {};
  for (const x of [...((body.recent_posts || {}).posts || []), ...((body.recent_reels || {}).posts || [])]) if (x && x.url) byId[x.id || x.url] = x;
  const posts = Object.values(byId).map(x => ({
    url: x.url,
    caption: (x.caption && x.caption.text) || '',
    likes: (x.metrics || {}).counts_hidden ? null : (x.metrics || {}).like_count,
    comments: (x.metrics || {}).comment_count || 0,
    timestamp: x.taken_at || null,
    pinned: !!x.is_pinned,
    image: ((((x.media || [])[0] || {}).images || [])[0] || {}).url || null
  })).sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)).slice(0, 12);
  const links = [p.external_url, ...((p.bio_links || []).map(l => l && l.url))].filter(Boolean);
  const uniqLinks = [...new Set(links)];
  const bio = p.biography || '';
  const name = p.name || '';
  const captions = posts.map(x => x.caption).join(' \\n ');
  const likesHidden = posts.length > 0 && posts.every(x => x.likes == null);
  const eng = x => (likesHidden ? 0 : Math.max(x.likes || 0, 0)) + Math.max(x.comments || 0, 0);
  const avgEng = posts.length ? posts.reduce((s, x) => s + eng(x), 0) / posts.length : 0;
  const er = followers ? Math.round((avgEng / followers) * 1000) / 10 : 0;
  const avgComments = posts.length ? posts.reduce((s, x) => s + x.comments, 0) / posts.length : 0;
  const now = Date.now();
  const recent = posts.filter(x => x.timestamp && now - new Date(x.timestamp).getTime() < 30 * DAY).length;
  const newest = posts.map(x => new Date(x.timestamp || 0).getTime()).sort((a, b) => b - a)[0] || 0;
  const digitalStore = uniqLinks.find(l => DIGITAL_STORE.test(l));
  const maybeStore = uniqLinks.find(l => MAYBE_STORE.test(l));
  const linkPage = uniqLinks.find(l => LINKPAGE.test(l));
  const productInText = PRODUCT_WORDS.test(bio) || uniqLinks.some(l => PRODUCT_WORDS.test(l)) || (p.bio_links || []).some(l => PRODUCT_WORDS.test(l.title || ''));
  const text = handle + ' ' + bio + ' ' + name + ' ' + captions;
  const ngPlace = text.match(NG_PLACE);
  const ngSlang = text.match(NG_SLANG);
  const faceless = FACELESS.test(bio + ' ' + name + ' ' + handle);
  const brand = BRAND.test(bio + ' ' + name);
  const email = (bio.match(EMAIL) || [])[0] || (p.biography_emails || [])[0] || null;
  const a = {
    followers_in_range: followers >= cfg.minFollowers && followers <= cfg.maxFollowers,
    real_engagement: er >= cfg.minEngagement,
    contact_email: !!email,
    business_links: uniqLinks.length > 0,
    no_digital_product: !digitalStore && !productInText,
    niche_fit: !!nicheByUser[handle],
    buying_power: er >= 2 && followers >= cfg.minFollowers,
    posts_consistently: recent >= 4 && now - newest < cfg.maxDaysSincePost * DAY
  };
  const reasons = [];
  if (!a.followers_in_range) reasons.push('followers outside ' + cfg.minFollowers + '-' + cfg.maxFollowers);
  if (!a.no_digital_product) reasons.push('already sells something (' + (digitalStore || 'bio mentions a product') + ')');
  if (!ngPlace && !ngSlang) reasons.push('no Nigerian signal');
  if (!a.posts_consistently) reasons.push('not posting consistently');
  const lowButTalkative = !a.real_engagement && er >= cfg.reviewEngagement && avgComments >= cfg.reviewMinComments;
  if (!a.real_engagement && !lowButTalkative) reasons.push('engagement ' + er + '% is under ' + cfg.minEngagement + '%');
  const review = [];
  if (maybeStore && a.no_digital_product) review.push('has a ' + maybeStore.replace(/^https?:\\/\\//, '').split('/')[0] + ' link that may sell digital products or sessions');
  if (!ngPlace && ngSlang) review.push('only Nigerian slang ("' + ngSlang[0] + '"), no Nigerian place');
  if (faceless) review.push('may be a faceless, AI or animation page');
  if (brand) review.push('may be a brand, community or media page, not a person');
  if (likesHidden) review.push('likes are hidden; engagement uses comments only');
  if (lowButTalkative) review.push('engagement is only ' + er + '% but posts average ' + Math.round(avgComments) + ' comments');
  const leadMagnet = (captions + ' ' + bio).match(LEAD_MAGNET);
  out.push({ json: {
    handle,
    full_name: name || null,
    profile_url: 'https://www.instagram.com/' + handle + '/',
    niche_id: nicheByUser[handle] || null,
    followers,
    avg_likes: posts.length && !likesHidden ? Math.round(posts.reduce((s, x) => s + Math.max(x.likes || 0, 0), 0) / posts.length) : null,
    avg_comments: posts.length ? Math.round(avgComments) : null,
    engagement_rate: er,
    bio,
    bio_link: uniqLinks[0] || null,
    link_type: digitalStore ? 'store' : linkPage ? 'linkinbio' : uniqLinks.length ? 'website' : 'none',
    link_page: linkPage || null,
    contact_email: email,
    location_signal: ngPlace ? 'Mentions "' + ngPlace[0].trim() + '"' : ngSlang ? 'Uses Nigerian slang "' + ngSlang[0] + '"' : null,
    audit: a,
    passes: reasons.length === 0,
    lead_magnet: leadMagnet ? leadMagnet[0] : null,
    reject_reasons: reasons,
    review_reasons: review,
    recent_posts: posts.slice(0, 8).map(x => ({ url: x.url, caption: x.caption.slice(0, 400), comments: x.comments, likes: x.likes, posted_at: x.timestamp, image: x.image }))
  }});
}
return out;`
    },
    output: [{ handle: 'creator_one', passes: true, link_page: 'https://linktr.ee/creatorone', link_type: 'linkinbio', audit: {}, recent_posts: [], reject_reasons: [], review_reasons: [] }]
  }
});

const hasLinkPage = ifElse({
  version: 2.2,
  config: {
    name: 'Check Link-in-bio Page?',
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
        conditions: [
          { leftValue: expr('{{ $json.passes }}'), operator: { type: 'boolean', operation: 'true', singleValue: true } },
          { leftValue: expr('{{ $json.link_page }}'), operator: { type: 'string', operation: 'notEmpty', singleValue: true } }
        ],
        combinator: 'and'
      }
    }
  }
});

const fetchLinkPage = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.5,
  config: {
    name: 'Fetch Link-in-bio Page',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'GET',
      url: expr('{{ $json.link_page }}'),
      options: { timeout: 15000, response: { response: { neverError: true, responseFormat: 'text', outputPropertyName: 'page' } } }
    },
    output: [{ page: '<html>linktr.ee ... wa.me ... youtube</html>' }]
  }
});

const markLinkPage = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Look For Store Links',
    parameters: {
      mode: 'runOnceForEachItem',
      language: 'javaScript',
      jsCode: `const c = { ...$('Check Link-in-bio Page?').item.json };
const html = String($json.page || '');
const DIGITAL_STORE = /(selar\\.(co|com)|stan\\.store|gumroad|mainstack|payhip|kajabi|teachable|thinkific|podia|systeme\\.io|chariow|nestuge|learnworlds|skool\\.com)/i;
const MAYBE_STORE = /(myshopify|shopify\\.com|paystack\\.(shop|com)|flutterwave\\.(store|com)|paypal\\.me|conectr\\.me|eventbrite|superprofile|topmate)/i;
const m = html.match(DIGITAL_STORE);
const maybe = html.match(MAYBE_STORE);
if (m) {
  c.audit = { ...c.audit, no_digital_product: false };
  c.passes = false;
  c.reject_reasons = [...(c.reject_reasons || []), 'link-in-bio page has a store link (' + m[0] + ')'];
} else {
  c.link_note = html ? 'Link-in-bio page has no digital store links' : 'Could not read link-in-bio page';
  if (maybe) c.review_reasons = [...(c.review_reasons || []), 'link-in-bio page has a ' + maybe[0] + ' link that may sell digital products'];
}
return { json: c };`
    },
    output: [{ handle: 'creator_one', passes: true, link_note: 'Link-in-bio page has no store links' }]
  }
});

const joinLinkChecks = merge({
  version: 3.2,
  config: { name: 'Join Link Checks', parameters: { mode: 'append' } }
});

const pickPosts = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Pick Posts To Read',
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `const cfg = $('Finder Settings').first().json;
const survivors = $input.all().map(i => i.json).filter(c => c.passes).sort((a, b) => (b.engagement_rate || 0) - (a.engagement_rate || 0)).slice(0, cfg.maxCommentCreators);
const out = [];
for (const c of survivors) {
  const top = [...(c.recent_posts || [])].sort((a, b) => (b.comments || 0) - (a.comments || 0)).slice(0, cfg.postsPerCreator);
  for (const p of top) out.push({ json: { url: p.url, handle: c.handle } });
}
if (!out.length) return [{ json: { none: true } }];
return out;`
    },
    output: [{ url: 'https://www.instagram.com/p/abc/', handle: 'creator_one' }]
  }
});

const anyPosts = ifElse({
  version: 2.2,
  config: {
    name: 'Any Posts To Read?',
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
        conditions: [{ leftValue: expr('{{ $json.url }}'), operator: { type: 'string', operation: 'notEmpty', singleValue: true } }],
        combinator: 'and'
      }
    }
  }
});

const getComments = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.5,
  config: {
    name: 'Tapline Get Comments',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'GET',
      url: expr("{{ $('Finder Settings').first().json.taplineBase }}/v1/instagram/post/comments"),
      authentication: 'genericCredentialType',
      genericAuthType: 'httpTemplatedCustomAuth',
      sendQuery: true,
      specifyQuery: 'keypair',
      queryParameters: { parameters: [{ name: 'url', value: expr('{{ $json.url }}') }] },
      options: { batching: { batch: { batchSize: 3, batchInterval: 1000 } }, timeout: 60000 }
    },
    credentials: { httpTemplatedCustomAuth: newCredential('Tapline API key') },
    output: [{ comments: [{ text: 'Please teach me how you did this', author: { handle: 'fan_1' } }] }]
  }
});

const score = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Score And Build Rows',
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `const cfg = $('Finder Settings').first().json;
const niches = $('Get Active Niches').all().map(i => i.json).filter(n => n.id);
const kw = new Set(['teach','how do i','how did you','how do you','how can i','how to','tutorial','please do a video','drop the','please share','can you share','share the','send me','i need this','where can i learn','do you have a class','class?','course','i wan learn','i want to learn','part 2','show us how','step by step','guide','mentor','coach me','full video','full plan','recipe','template','checklist']);
for (const n of niches) for (const k of (n.demand_keywords || [])) kw.add(String(k).toLowerCase());
const words = [...kw];
const isAsk = t => { const s = String(t || '').toLowerCase(); return words.some(w => s.includes(w)) || /\\bhow\\b.*\\?/.test(s); };
let picked = [];
let responses = [];
try { picked = $('Pick Posts To Read').all().map(i => i.json).filter(x => x.url); } catch (e) { picked = []; }
try { responses = $('Tapline Get Comments').all().map(i => i.json); } catch (e) { responses = []; }
const read = new Set(picked.map(p => p.handle));
const byCreator = {};
let commentsRead = 0;
responses.forEach((r, idx) => {
  const post = picked[idx];
  if (!post) return;
  const body = r.body || r;
  for (const cm of (body.comments || [])) {
    commentsRead += 1;
    const who = ((cm.author || {}).handle || '').toLowerCase();
    if (!cm.text || who === post.handle) continue;
    (byCreator[post.handle] = byCreator[post.handle] || []).push({ text: cm.text, username: who || null, post_url: post.url });
  }
});
const creators = $('Join Link Checks').all().map(i => i.json).filter(c => c.handle);
const rows = [];
let qualified = 0;
let review = 0;
for (const c of creators) {
  const asks = (byCreator[c.handle] || []).filter(x => isAsk(x.text));
  const distinct = [...new Map(asks.map(a => [(a.username || a.text).toLowerCase(), a])).values()];
  const demand = distinct.length;
  const engaged = (c.followers || 0) * ((c.engagement_rate || 0) / 100);
  const est = Math.round(engaged * 0.03 * cfg.priceUsd);
  const wasRead = read.has(c.handle);
  const ok = c.passes;
  const reviewReasons = c.review_reasons || [];
  const stage = ok ? (reviewReasons.length ? 'needs_review' : 'qualified') : 'rejected';
  if (stage === 'qualified') qualified += 1;
  if (stage === 'needs_review') review += 1;
  const reasons = [...(c.reject_reasons || [])];
  const sample = distinct.sort((a, b) => b.text.length - a.text.length).slice(0, 6);
  const parts = [
    (c.followers || 0).toLocaleString('en-US') + ' followers, ' + c.engagement_rate + '% engagement.',
    wasRead ? (demand ? 'Bonus: ' + (demand === 1 ? '1 person' : demand + ' different people') + ' asked to learn in the comments of their top ' + cfg.postsPerCreator + ' posts.' : 'Nobody asked to learn in the comments we read (not required).') : null,
    c.lead_magnet ? 'Bonus: already gives away a free resource ("' + c.lead_magnet + '"), so the audience takes offers but there is nothing to buy.' : null,
    sample[0] ? 'For example: "' + sample[0].text.slice(0, 140) + '".' : null,
    c.link_type === 'none' ? 'No link in bio.' : (c.link_note ? c.link_note + '.' : (c.link_type === 'store' ? 'Has a store link.' : 'Link in bio has no store.')),
    c.location_signal ? c.location_signal + '.' : null,
    stage === 'needs_review' ? 'Needs review: ' + reviewReasons.join('; ') + '.' : null,
    ok ? null : 'Not a lead: ' + reasons.join('; ') + '.'
  ].filter(Boolean);
  rows.push({
    platform: 'instagram',
    handle: c.handle,
    full_name: c.full_name,
    profile_url: c.profile_url,
    niche_id: c.niche_id,
    followers: c.followers,
    avg_likes: c.avg_likes,
    avg_comments: c.avg_comments,
    engagement_rate: c.engagement_rate,
    bio: c.bio,
    bio_link: c.bio_link,
    link_type: c.link_type,
    contact_email: c.contact_email,
    location_signal: c.location_signal,
    audit: { ...c.audit, niche_fit: !!c.niche_id },
    audit_passed: ok,
    review_reasons: stage === 'needs_review' ? reviewReasons : [],
    demand_score: demand,
    evidence_summary: parts.join(' '),
    sample_comments: sample,
    recent_posts: c.recent_posts,
    top_question: sample[0] ? sample[0].text.slice(0, 300) : null,
    est_launch_revenue: est,
    stage
  });
}
return [{ json: { rows, qualified, review, audited: creators.length, commentsRead } }];`
    },
    output: [{ rows: [{ handle: 'creator_one', stage: 'qualified' }], qualified: 1, review: 0, audited: 1, commentsRead: 30 }]
  }
});

const hasRows = ifElse({
  version: 2.2,
  config: {
    name: 'Anything To Save?',
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
        conditions: [{ leftValue: expr('{{ $json.rows }}'), operator: { type: 'array', operation: 'notEmpty', singleValue: true } }],
        combinator: 'and'
      }
    }
  }
});

const saveCreators = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.5,
  config: {
    name: 'Save Creators',
    parameters: {
      method: 'POST',
      url: SB + '/creators?on_conflict=platform,handle',
      authentication: 'predefinedCredentialType',
      nodeCredentialType: 'supabaseApi',
      sendHeaders: true,
      headerParameters: { parameters: [{ name: 'Prefer', value: 'resolution=merge-duplicates,return=minimal' }] },
      sendBody: true,
      contentType: 'json',
      specifyBody: 'json',
      jsonBody: expr('{{ JSON.stringify($json.rows) }}')
    },
    credentials: { supabaseApi: newCredential('Supabase creator-pipeline') },
    output: [{}]
  }
});

const summarize = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Summarize Run',
    executeOnce: true,
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `const get = (name, f) => { try { return f($(name)); } catch (e) { return null; } };
const found = get('Pick New Creators', n => n.first().json.accountsFound) || 0;
const s = get('Score And Build Rows', n => n.first().json) || { qualified: 0, review: 0, audited: 0, commentsRead: 0 };
const runId = $('Log Run Start').first().json.id;
const notes = !s.audited ? 'Tapline search returned ' + found + ' accounts; none were new and in the follower range this run.' :
  'Tapline search returned ' + found + ' accounts, audited ' + s.audited + ' new profiles, read ' + s.commentsRead + ' comments; ' + s.qualified + ' qualified, ' + (s.review || 0) + ' need your review.';
return [{ json: { runId, body: { status: 'success', finished_at: new Date().toISOString(), items_in: s.audited || 0, items_out: (s.qualified || 0) + (s.review || 0), notes } } }];`
    },
    output: [{ runId: 'run-uuid', body: { status: 'success', items_in: 12, items_out: 3, notes: 'ok' } }]
  }
});

const logFinish = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.5,
  config: {
    name: 'Log Run Finish',
    parameters: {
      method: 'PATCH',
      url: expr(SB + '/agent_runs?id=eq.{{ $json.runId }}'),
      authentication: 'predefinedCredentialType',
      nodeCredentialType: 'supabaseApi',
      sendBody: true,
      contentType: 'json',
      specifyBody: 'json',
      jsonBody: expr('{{ JSON.stringify($json.body) }}')
    },
    credentials: { supabaseApi: newCredential('Supabase creator-pipeline') },
    output: [{}]
  }
});

const onFailure = trigger({
  type: 'n8n-nodes-base.errorTrigger',
  version: 1,
  config: { name: 'When Finder Fails', output: [{ execution: { error: { message: 'Tapline timed out' } } }] }
});

const logError = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.5,
  config: {
    name: 'Mark Run As Failed',
    parameters: {
      method: 'PATCH',
      url: SB + '/agent_runs?agent=eq.finder&status=eq.running',
      authentication: 'predefinedCredentialType',
      nodeCredentialType: 'supabaseApi',
      sendBody: true,
      contentType: 'json',
      specifyBody: 'json',
      jsonBody: expr('{{ JSON.stringify({ status: "error", finished_at: new Date().toISOString(), notes: "Failed at " + ($json.execution?.lastNodeExecuted || "unknown step") + ": " + ($json.execution?.error?.message || "unknown error") }) }}')
    },
    credentials: { supabaseApi: newCredential('Supabase creator-pipeline') },
    output: [{}]
  }
});

const note = sticky('## Finder (Tapline)\nEvery day: searches Instagram bios for each active niche\'s search phrases (Supabase `niches.search_queries`, add `@ca`/`@gb` for a country), skips known creators and anyone outside 10k-300k, pulls each new profile with its latest posts, audits it (Nigerian, no digital product, posting in the last 14 days, 1%+ engagement), reads comments on the best few as a bonus, and saves leads to Supabase.\n\n**About 170 Tapline credits a run** with these settings (search 7, profile 3, comments 2 each).\n\n**Credentials:** `Tapline API key` (Custom Auth template with the header and key from tapline.sh) and `Supabase creator-pipeline` (service role key). If Tapline\'s API address is different, change `taplineBase` in **Finder Settings**.', [], { color: 4 });

export default workflow('creator-finder-tapline', 'Creator Pipeline - Finder')
  .add(daily)
  .to(settings)
  .add(manual)
  .to(settings)
  .add(settings)
  .to(logStart)
  .to(getNiches)
  .to(getKnown)
  .to(buildSearches)
  .to(searchUsers)
  .to(pickNew)
  .to(anyNew
    .onTrue(getProfiles.to(audit).to(hasLinkPage
      .onTrue(fetchLinkPage.to(markLinkPage).to(joinLinkChecks.input(0)))
      .onFalse(joinLinkChecks.input(1))))
    .onFalse(summarize))
  .add(joinLinkChecks)
  .to(pickPosts)
  .to(anyPosts
    .onTrue(getComments.to(score))
    .onFalse(score))
  .add(score)
  .to(hasRows
    .onTrue(saveCreators.to(summarize))
    .onFalse(summarize))
  .add(summarize)
  .to(logFinish)
  .add(onFailure)
  .to(logError)
  .add(note);
