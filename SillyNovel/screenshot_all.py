from playwright.sync_api import sync_playwright
import os

screenshot_dir = r'C:\Users\heor\Documents\AI\SillyNovel\screenshots'
os.makedirs(screenshot_dir, exist_ok=True)

routes = [
    ('/writer', 'writer'),
    ('/characters', 'characters'),
    ('/worldbook', 'worldbook'),
    ('/style-lab', 'style-lab'),
    ('/theater', 'theater'),
    ('/settings', 'settings'),
]

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={'width': 1440, 'height': 900})

    for path, name in routes:
        page.goto(f'http://localhost:5174{path}')
        page.wait_for_load_state('networkidle')
        page.wait_for_timeout(500)  # extra render time
        page.screenshot(path=f'{screenshot_dir}/{name}.png', full_page=False)
        print(f'Screenshot saved: {screenshot_dir}/{name}.png')

    browser.close()
