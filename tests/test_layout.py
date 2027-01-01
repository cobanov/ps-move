"""Check desktop routes and local guide links without opening a controller."""
import re
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit

from aiohttp.test_utils import TestClient, TestServer

from src import ROOT
from src.bridge import dashboard


class DesktopRoutes(unittest.IsolatedAsyncioTestCase):
    async def test_studio_and_neon_hat(self):
        async with TestClient(TestServer(dashboard.create_app())) as client:
            with patch.object(dashboard, 'url', str(client.make_url('/')).rstrip('/')):
                studio = await client.get('/')
                self.assertEqual(studio.status, 200)
                game_path = '/games/neon-hat/games.html'
                self.assertIn(game_path, await studio.text())
                game = await client.get('/ui/games.html')
                self.assertEqual(game.status, 200)
                self.assertEqual(game.url.path, game_path)
                assets = re.findall(r"""(?:src|href)=["'](/[^"']+)["']""", await game.text())
                self.assertTrue(any('games.js' in item for item in assets))
                for item in assets:
                    async with client.get(item) as response:
                        self.assertEqual(response.status, 200, item)


class GuideLinks(unittest.TestCase):
    def test_local_links(self):
        guides = [ROOT/'README.md', *ROOT.glob('docs/*.md'), *ROOT.glob('examples/*/README.md')]
        for guide in guides:
            text = guide.read_text('utf8')
            for link in re.findall(r'(?:\]\(|<img src=")([^")]+)', text):
                url = urlsplit(link)
                if not url.scheme and url.path:
                    path = (guide.parent / url.path).resolve()
                    self.assertTrue(path.is_relative_to(ROOT) and path.exists(), f'{guide.name}: {link}')
