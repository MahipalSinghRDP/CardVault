/* CardVault: turns recognised card text into contact fields. No dependencies; runs on the phone. */
(function (root) {
  const words = csv => new RegExp('(?<!\\w)(?:' + csv.split(',').map(w => w.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?!\\w)', 'i');

  const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
  const SITE = /(?:https?:\/\/|www\.)[a-z0-9.-]+\.[a-z]{2,}[^\s]*/i;
  const BARE_SITE = /(?<![\w.@-])[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|co\.in|in|org|net|co|io|biz|info|ai|app)(?:\/\S*)?(?![\w@.-])/i;
  const PHONE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,6}/g;
  const NUMBER_THEN_PIN = /^\d{1,2}[\s.-]+\d{6}$/;
  const MOBILE_LABEL = /(?<!\w)(?:m|mob|mobile|cell|whatsapp|wa)\s*(?:no\.?)?\s*[:.-]?\s*$/i;
  const PREFIX = /^(m|mob|mobile|tel|ph|phone|e|email|w|web|add|address|off|office|hq|h\.o|ho|head office)\s*[:.-]\s*/i;
  const LABEL_ONLY = /^\W*(?:(?:m|mob|mobile|cell|tel|telephone|t|ph|phone|p|e|email|e-mail|mail|w|web|website|add|address|off|office|fax|f|whatsapp|wa|no|call|contact|hq|ho)\W*)+$/i;
  const PIN = /\b\d{6}\b/;
  const DOOR = /^(#?\d+[a-z0-9/-]*\s*,|\bno\.?\s*\d+|\bplot\b|\bflat\b|\bshop\b|\boffice\s*no)/i;
  const LEGAL_END = /(?<!\w)(?:ltd|limited|llp|inc|corp)\.?\s*$/i;
  const HONORIFIC = /^(?:(?:Dr|DR|dr)\.?|Md\.?)\s*[A-Z][A-Za-z.]*(?:\s+[A-Za-z.]+)*$/;
  const CITY = /^(bengaluru|bangalore|mumbai|new delhi|delhi|chennai|hyderabad|pune|kolkata|noida|gurgaon|gurugram|ahmedabad|jaipur|kochi|surat|indore|lucknow|chandigarh|coimbatore|mysuru|mysore|goa)$/i;

  const ADDRESS = words('road, rd, street, st, cross, main, floor, flr, building, bldg, tower, plaza, complex, nagar, layout, phase, sector, block, colony, marg, avenue, ave, opp, opposite, near, behind, beside, plot, bengaluru, bangalore, mumbai, delhi, chennai, hyderabad, pune, kolkata, india, karnataka, maharashtra, tamil nadu, residency, brigade, indiranagar, koramangala, jayanagar, whitefield, gujarat, rajasthan, kerala, telangana, noida, gurgaon, gurugram, ahmedabad, jaipur, kochi, surat, indore, lucknow, chandigarh, coimbatore, mysuru, mysore, goa');
  const ROLE = words('manager, director, founder, co-founder, ceo, cto, cfo, coo, partner, head, lead, executive, consultant, engineer, owner, proprietor, president, vp, specialist, coordinator, advisor, architect, officer, representative, advocate, doctor, dr., chairman, md');
  const COMPANY = words('pvt, ltd, limited, llp, inc, corp, co., company, enterprises, solutions, technologies, tech, services, travels, tours, world, group, associates, traders, industries, international, global, agency, consultants, studio, labs, ventures, holdings, exports, imports, bank, hospital, hotel, resorts, logistics, builders, developers, motors, jewellers, clinic, clinics, hearing, speech, dental, dentistry, diagnostics, pharmacy, academy, school, foundation, trust, interiors, designs, caterers, constructions, realty, properties, foods, textiles, electricals, systems, media, salon, spa, fitness, insurance, finance, law');

  const SENTENCE = /(?<!\w)(i|am|is|are|we|you|your|our|us|my|here|help|the|for|with|to|and|of|in|on|at|by|from|all|every|best|care|better|life|services?|since|welcome|thank|visit|call|quality|trusted?)(?!\w)|[!?:&"“”]/i;
  /** Higher is more like a person's name; 0 or less is not a name. */
  function nameScore(l, roleAt) {
    const w = l.text.split(/\s+/);
    if (l.text.length > 35 || /\d/.test(l.text) || w.length > 5 || SENTENCE.test(l.text) || COMPANY.test(l.text)) return 0;
    return 1 + (HONORIFIC.test(l.text) ? 5 : 0) + (w.length >= 2 && w.length <= 3 ? 2 : 0) + (w.every(x => /^\p{Lu}/u.test(x)) ? 1 : 0) + (roleAt >= 0 && Math.abs(l.at - roleAt) === 1 ? 3 : 0);
  }

  const PUBLIC_MAIL = ['gmail', 'yahoo', 'hotmail', 'outlook', 'icloud', 'rediffmail'];
  const SECOND_LEVEL = ['co', 'com', 'org', 'net', 'gov', 'ac', 'edu', 'firm', 'gen'];

  const count = (s, re) => (s.match(re) || []).length;
  const edges = s => s.replace(/^[\s,/;:|-]+|[\s,/;:|-]+$/g, '');
  const titleCase = s => /[a-z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s.'-])\p{L}/gu, c => c.toUpperCase());

  function domainToken(host) {
    const l = host.toLowerCase().split('.').filter(Boolean);
    if (l.length < 2) return '';
    l.pop();
    if (l.length > 1 && SECOND_LEVEL.includes(l[l.length - 1])) l.pop();
    return l[l.length - 1];
  }

  function isAddress(t) {
    return PIN.test(t) || count(t, /,/g) >= 2 || DOOR.test(t) || (ADDRESS.test(t) && !LEGAL_END.test(t));
  }

  function byProminence(lines) {
    if (lines.length < 2) return null;
    const h = [...lines].sort((a, b) => b.height - a.height);
    if (h[0].height >= h[1].height * 1.15) return h[0];
    const caps = lines.filter(l => l.text.length <= 42 && /\p{L}/u.test(l.text) && !/\p{Ll}/u.test(l.text));
    return caps.length === 1 ? caps[0] : lines[1];
  }

  /** lines: a string, or [{text, height}] where height is the printed text height. */
  function parseCard(lines) {
    if (typeof lines === 'string') lines = lines.split('\n').map(text => ({ text, height: 12 }));
    const out = { fullName: '', designation: '', companyName: '', mobilePhone: '', altPhone: '', email: '', website: '', address: '', city: '' };
    const phones = [], address = [], left = [];

    let at = 0;
    for (const line of lines) {
      let t = line.text.replace(/[|•]/g, ' ').trim();
      if (!t) continue;

      const mail = t.match(EMAIL);
      if (mail) { out.email ||= mail[0].toLowerCase(); t = t.replace(mail[0], ' ').trim(); }

      const site = t.match(SITE) || (COMPANY.test(t) ? null : t.match(BARE_SITE));
      if (site) { out.website ||= site[0].toLowerCase().replace(/[.,;/]+$/, ''); t = t.replace(site[0], ' ').trim(); }

      const source = t;
      t = source.replace(PHONE, (m, at) => {
        const v = m.trim(), n = count(v, /\d/g);
        if (n < 8 || n > 15 || NUMBER_THEN_PIN.test(v)) return m;
        phones.push({ v, mobile: MOBILE_LABEL.test(source.slice(0, at)) });
        return ' ';
      });

      t = edges(t.trim().replace(PREFIX, ''));
      if (count(t, /[\p{L}\p{N}]/gu) < 2 || LABEL_ONLY.test(t)) continue;
      (isAddress(t) ? address : left).push({ text: t, height: line.height, at: at++ });
    }

    const take = l => { if (l) left.splice(left.indexOf(l), 1); return l ? l.text : ''; };

    const role = left.find(l => l.text.length <= 45 && ROLE.test(l.text) && !HONORIFIC.test(l.text));
    out.designation = take(role);

    const tokens = [out.email.split('@')[1] || '', out.website.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0]]
      .map(domainToken).filter(d => d.length >= 4 && !PUBLIC_MAIL.includes(d)).map(d => d.replace(/-/g, ''));
    out.companyName = take(
      left.find(l => COMPANY.test(l.text)) ||
      left.find(l => { const s = l.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); return tokens.some(d => s.includes(d)); }) ||
      byProminence(left.filter(l => !HONORIFIC.test(l.text) && !SENTENCE.test(l.text))));

    const ranked = left.map(l => [nameScore(l, role ? role.at : -1), l]).sort((a, b) => b[0] - a[0]);
    const name = ranked.length && ranked[0][0] > 0 ? ranked[0][1] : null;
    out.fullName = name ? titleCase(name.text) : '';

    if (!out.companyName) {
      const d = domainToken(out.email.split('@')[1] || '');
      if (d && !PUBLIC_MAIL.includes(d)) out.companyName = d[0].toUpperCase() + d.slice(1);
    }

    // A city printed on its own above a full address is the person's branch, not part of that address.
    if (address.length > 1 && CITY.test(address[0].text) && address.slice(1).some(a => PIN.test(a.text))) {
      out.city = titleCase(address.shift().text);
    }
    out.address = address.map(a => a.text).join(', ');

    const mobile = phones.find(p => p.mobile) || phones[0];
    const alt = phones.find(p => mobile && p.v !== mobile.v);
    out.mobilePhone = mobile ? mobile.v : '';
    out.altPhone = alt ? alt.v : '';
    return out;
  }

  /** Digits-only international number, as wa.me expects. */
  function waNumber(phone, countryCode) {
    let d = phone.replace(/\D/g, '');
    if (phone.trim().startsWith('+')) return d;
    if (d.length === 11 && d[0] === '0') d = d.slice(1);
    return d.length === 10 ? countryCode.replace(/\D/g, '') + d : d;
  }

  const api = { parseCard, waNumber };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else Object.assign(root, api);
})(this);
