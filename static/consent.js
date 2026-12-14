/*
 * Cookie consent and Google Analytics 4 loader.
 *
 * Nothing from Google is requested until the visitor clicks Accept. The choice
 * (granted or denied) is kept in localStorage so the banner is not shown again.
 * Consent mode starts with everything denied and only analytics_storage is
 * updated to granted; ad storage stays denied because the site has no ads.
 */
(function () {
    'use strict';

    var script = document.currentScript;
    var measurementId = script && script.getAttribute('data-measurement-id');
    if (!measurementId) return;

    var STORAGE_KEY = 'mass-lottery-analytics-consent';
    var CAMPAIGN_KEY = 'mass-lottery-campaign';
    // UTM parameter -> gtag campaign field.
    var CAMPAIGN_FIELDS = {
        utm_source: 'campaign_source',
        utm_medium: 'campaign_medium',
        utm_campaign: 'campaign_name',
        utm_term: 'campaign_term',
        utm_content: 'campaign_content',
        utm_id: 'campaign_id'
    };

    var banner = document.getElementById('consent-banner');
    var acceptBtn = document.getElementById('consent-accept');
    var declineBtn = document.getElementById('consent-decline');
    var loaded = false;

    function readChoice() {
        try { return window.localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
    }

    function saveChoice(value) {
        try { window.localStorage.setItem(STORAGE_KEY, value); } catch (e) { /* storage blocked */ }
    }

    // Keep UTM tags from the landing URL for this tab's session, so a visitor
    // who arrives from LinkedIn and accepts on a later page is still attributed.
    function rememberCampaign() {
        var params = new URLSearchParams(window.location.search);
        var campaign = {};
        var found = false;
        Object.keys(CAMPAIGN_FIELDS).forEach(function (param) {
            var value = params.get(param);
            if (value) {
                campaign[CAMPAIGN_FIELDS[param]] = value;
                found = true;
            }
        });
        if (found) {
            try { window.sessionStorage.setItem(CAMPAIGN_KEY, JSON.stringify(campaign)); } catch (e) { /* ignore */ }
        }
        return found;
    }

    function takeStoredCampaign() {
        try {
            var value = window.sessionStorage.getItem(CAMPAIGN_KEY);
            window.sessionStorage.removeItem(CAMPAIGN_KEY);
            return value ? JSON.parse(value) : null;
        } catch (e) {
            return null;
        }
    }

    function loadAnalytics(urlHasCampaign) {
        if (loaded) return;
        loaded = true;

        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };

        window.gtag('consent', 'default', {
            ad_storage: 'denied',
            ad_user_data: 'denied',
            ad_personalization: 'denied',
            analytics_storage: 'denied'
        });
        window.gtag('consent', 'update', { analytics_storage: 'granted' });

        var config = {
            allow_google_signals: false,
            allow_ad_personalization_signals: false
        };
        // GA4 reads UTM tags from the page URL itself. Only when the visitor
        // accepted on a page without them, pass the ones saved at landing.
        var campaign = takeStoredCampaign();
        if (campaign && !urlHasCampaign) {
            Object.keys(campaign).forEach(function (key) { config[key] = campaign[key]; });
        }

        window.gtag('js', new Date());
        window.gtag('config', measurementId, config);

        var tag = document.createElement('script');
        tag.async = true;
        tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId);
        document.head.appendChild(tag);
    }

    // Delete _ga cookies on this host and each parent domain GA may have used.
    function clearAnalyticsCookies() {
        var parts = window.location.hostname.split('.');
        var domains = [''];
        for (var i = 0; i < parts.length - 1; i++) {
            domains.push('; domain=.' + parts.slice(i).join('.'));
        }
        document.cookie.split(';').forEach(function (cookie) {
            var name = cookie.split('=')[0].trim();
            if (name === '_ga' || name.indexOf('_ga_') === 0 || name === '_gid') {
                domains.forEach(function (domain) {
                    document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + domain;
                });
            }
        });
    }

    function showBanner() {
        if (!banner) return;
        banner.hidden = false;
        if (acceptBtn) acceptBtn.focus();
    }

    function hideBanner() {
        if (banner) banner.hidden = true;
    }

    var urlHasCampaign = rememberCampaign();
    var choice = readChoice();

    if (choice === 'granted') {
        loadAnalytics(urlHasCampaign);
    } else if (choice !== 'denied') {
        if (banner) banner.hidden = false;
    }

    if (acceptBtn) {
        acceptBtn.addEventListener('click', function () {
            saveChoice('granted');
            hideBanner();
            loadAnalytics(urlHasCampaign);
        });
    }

    if (declineBtn) {
        declineBtn.addEventListener('click', function () {
            var wasLoaded = loaded;
            saveChoice('denied');
            hideBanner();
            if (wasLoaded) {
                window.gtag('consent', 'update', { analytics_storage: 'denied' });
                window['ga-disable-' + measurementId] = true;
            }
            clearAnalyticsCookies();
            if (wasLoaded) {
                // Reload so the Google script is no longer on the page.
                window.location.reload();
            }
        });
    }

    document.querySelectorAll('[data-consent-settings]').forEach(function (button) {
        button.addEventListener('click', showBanner);
    });
})();
