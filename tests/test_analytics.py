import os

import pytest

from app import app

MEASUREMENT_ID = 'G-TEST12345'


@pytest.fixture
def client():
    app.config['TESTING'] = True
    with app.test_client() as client:
        yield client


@pytest.fixture
def with_measurement_id(monkeypatch):
    monkeypatch.setenv('ANALYTICS_MEASUREMENT_ID', MEASUREMENT_ID)


@pytest.fixture
def without_measurement_id(monkeypatch):
    monkeypatch.delenv('ANALYTICS_MEASUREMENT_ID', raising=False)


@pytest.mark.parametrize('path', ['/', '/privacy'])
def test_no_analytics_without_id(client, without_measurement_id, path):
    html = client.get(path).get_data(as_text=True)
    assert 'googletagmanager.com' not in html
    assert 'gtag' not in html
    assert 'consent.js' not in html
    assert 'consent-banner' not in html


def test_empty_id_loads_nothing(client, monkeypatch):
    monkeypatch.setenv('ANALYTICS_MEASUREMENT_ID', '  ')
    html = client.get('/').get_data(as_text=True)
    assert 'consent.js' not in html


def test_tag_manager_id_is_rejected(client, monkeypatch):
    monkeypatch.setenv('ANALYTICS_MEASUREMENT_ID', 'GTM-ABC1234')
    html = client.get('/').get_data(as_text=True)
    assert 'GTM-ABC1234' not in html
    assert 'consent.js' not in html


def test_banner_present_with_id(client, with_measurement_id):
    html = client.get('/').get_data(as_text=True)
    assert 'id="consent-banner"' in html
    assert 'id="consent-accept"' in html
    assert 'id="consent-decline"' in html
    assert f'data-measurement-id="{MEASUREMENT_ID}"' in html


def test_google_script_not_in_page_before_consent(client, with_measurement_id):
    # gtag.js is only added by consent.js after the visitor clicks Accept.
    html = client.get('/').get_data(as_text=True)
    assert 'googletagmanager.com' not in html


def test_privacy_page(client):
    response = client.get('/privacy')
    assert response.status_code == 200
    html = response.get_data(as_text=True)
    assert 'Google Analytics 4' in html
    assert '2 months' in html
    assert 'Google signals' in html


def test_footer_links_to_privacy(client):
    html = client.get('/').get_data(as_text=True)
    assert 'href="/privacy"' in html


def test_admin_paths_excluded(with_measurement_id):
    with app.test_request_context('/admin/settings'):
        from flask import render_template
        html = render_template('privacy.html')
    assert 'consent.js' not in html


def test_consent_script_defaults_to_denied():
    path = os.path.join(os.path.dirname(__file__), '..', 'static', 'consent.js')
    with open(path) as f:
        js = f.read()
    assert "analytics_storage: 'denied'" in js
    assert "'consent', 'update', { analytics_storage: 'granted' }" in js
    assert 'allow_google_signals: false' in js
