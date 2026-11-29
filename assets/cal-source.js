/* Booking source tag (2026-11-18).
   Stamps every Calendly link on the page with utm_medium=website.<page>.<where the visitor came from>
   so each booking in Supabase calendly_booking_sources shows its source.
   Uses utm_medium ONLY: utm_source / utm_content / utm_term / utm_campaign are reserved for the
   Meta ad id / fbc / fbp / event id (see assets/fbc-fbp.js). Changes nothing visible on the page. */
(function () {
  function clean(s) {
    return (s || '').toString().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  }
  function param(name) {
    var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(window.location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
  }
  function store(v) {
    try { window.localStorage.setItem('mpc_from', v); } catch (e) {}
    try { document.cookie = 'mpc_from=' + encodeURIComponent(v) + ';path=/;max-age=' + (30 * 86400) + ';SameSite=Lax'; } catch (e) {}
  }
  function stored() {
    try { var v = window.localStorage.getItem('mpc_from'); if (v) return v; } catch (e) {}
    var m = /(?:^|; )mpc_from=([^;]*)/.exec(document.cookie || '');
    return m ? decodeURIComponent(m[1]) : '';
  }

  var host = window.location.hostname.replace(/^www\./, '');
  var ref = '';
  try { ref = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch (e) {}
  if (ref === host) ref = '';
  var arrived = clean(param('src') || param('utm_source') || (param('adid') || param('fbclid') ? 'meta' : '') || ref);
  if (arrived) store(arrived);

  // Organic post tag (2026-11-28): ?src=<ig|yt|li|fb>NNNN&cta=<slug> becomes <platform>.<post_id>.<cta>.
  var organic = '';
  var srcRaw = clean(param('src'));
  var om = /^(ig|yt|li|fb)[0-9]{4}$/.exec(srcRaw);
  if (om) {
    var platforms = { ig: 'instagram', yt: 'youtube', li: 'linkedin', fb: 'facebook' };
    organic = platforms[om[1]] + '.' + srcRaw + '.' + (clean(param('cta')) || 'link');
  }

  // Email/nurture tag (2026-11-29): a link carrying ?utm_medium=<channel>.<campaign>.<detail> (e.g. keap.evergreen.slot10-tue)
  // is kept for the whole visit so the form submission and the Calendly embed carry the same tag. The older Track 1/3 style
  // ?src=keap-trackN-<step> maps to keap.trackN.<step>. Tracking only, nothing visible changes.
  var campaignTag = '';
  var umRaw = (param('utm_medium') || '').toLowerCase().replace(/[^a-z0-9_.-]+/g, '');
  if (/^[a-z0-9_]+\.[a-z0-9_-]+\.[a-z0-9_-]+$/.test(umRaw)) {
    campaignTag = umRaw.slice(0, 80);
  } else {
    var km = /^keap-(track[0-9])-([a-z0-9_]+)$/.exec(srcRaw);
    if (km) campaignTag = 'keap.' + km[1] + '.' + km[2];
  }
  try {
    if (campaignTag) window.sessionStorage.setItem('mpc_tag', campaignTag);
    else campaignTag = window.sessionStorage.getItem('mpc_tag') || '';
  } catch (e) {}

  window.mpcCampaignTag = function () { return campaignTag || organic || ''; };

  window.mpcSourceTag = function () {
    if (campaignTag) return campaignTag;
    if (organic) return organic;
    var page = clean((window.location.pathname.split('/').pop() || 'index').replace(/\.html$/, '')) || 'index';
    return 'website.' + page + '.' + (arrived || clean(stored()) || 'direct');
  };

  window.mpcTagCalendlyLink = function (link) {
    if (!link || link.indexOf('calendly.com') === -1 || link.indexOf('utm_medium=') !== -1) return link;
    return link + (link.indexOf('?') === -1 ? '?' : '&') + 'utm_medium=' + encodeURIComponent(window.mpcSourceTag());
  };

  function tagAll() {
    var links = document.querySelectorAll('a[href*="calendly.com"]');
    for (var i = 0; i < links.length; i++) {
      links[i].setAttribute('href', window.mpcTagCalendlyLink(links[i].getAttribute('href')));
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tagAll);
  else tagAll();
})();
