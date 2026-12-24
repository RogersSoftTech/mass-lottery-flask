import struct
from urllib.parse import urljoin

import pytest

from app import app

MANIFEST_URL = '/static/manifest.webmanifest'


@pytest.fixture
def client():
    app.config['TESTING'] = True
    with app.test_client() as client:
        yield client


@pytest.fixture
def manifest(client):
    return client.get(MANIFEST_URL).get_json()


@pytest.mark.parametrize('path', ['/', '/privacy'])
def test_pages_link_manifest(client, path):
    html = client.get(path).get_data(as_text=True)
    assert f'<link rel="manifest" href="{MANIFEST_URL}">' in html


def test_manifest_served_with_content_type(client):
    response = client.get(MANIFEST_URL)
    assert response.status_code == 200
    assert response.mimetype == 'application/manifest+json'


def test_manifest_fields(manifest):
    for field in ('name', 'short_name', 'description', 'background_color', 'theme_color'):
        assert manifest[field]
    assert manifest['id'] == '/'
    assert manifest['start_url'] == '/'
    assert manifest['scope'] == '/'
    assert manifest['display'] == 'standalone'


def test_manifest_icon_set(manifest):
    icons = {(icon['sizes'], icon['purpose']) for icon in manifest['icons']}
    assert icons == {('192x192', 'any'), ('512x512', 'any'), ('512x512', 'maskable')}


def test_every_icon_is_served_at_its_declared_size(client, manifest):
    for icon in manifest['icons']:
        response = client.get(urljoin(MANIFEST_URL, icon['src']))
        assert response.status_code == 200, icon['src']
        assert response.mimetype == 'image/png', icon['src']
        # PNG width and height are the first two fields of the IHDR chunk.
        width, height = struct.unpack('>II', response.data[16:24])
        assert f'{width}x{height}' == icon['sizes'], icon['src']
