"""
Captures the README screenshots from the running app (API on :4000, web on :5173,
after `npm run seed`). Creates a demo user with sample bookings first.

  pip install playwright && python3 scripts/screenshots.py docs/screenshots
"""
import json, os, sys, urllib.request
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]
BASE = 'http://localhost:5173'
API = 'http://localhost:4000'

def post(path, body, token=None):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(), method='POST',
                                 headers={'Content-Type': 'application/json', **({'Authorization': f'Bearer {token}'} if token else {})})
    try:
        return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        return json.load(e)

def get(path, token):
    req = urllib.request.Request(API + path, headers={'Authorization': f'Bearer {token}'})
    return json.load(urllib.request.urlopen(req))

# A demo user with a couple of bookings, one cancelled.
email = 'priya@example.com'
auth = post('/api/auth/login', {'email': email, 'password': 'secret123'})
if 'token' not in auth:
    auth = post('/api/auth/register', {'name': 'Priya Shah', 'email': email, 'password': 'secret123'})
token = auth['token']
if not get('/api/bookings/me', token)['bookings']:
    events = {e['code']: e for e in get('/api/events', token)['events']}
    post(f"/api/events/{events['JSCONF-BLR']['id']}/book", {'tickets': 2}, token)
    b = post(f"/api/events/{events['CLASSICAL-PUNE']['id']}/book", {'tickets': 1}, token)
    post(f"/api/events/{events['SUNBURN-GOA']['id']}/book", {'tickets': 4}, token)
    post(f"/api/bookings/{b['booking']['id']}/cancel", {}, token)

def login(page, who, pw):
    page.goto(BASE + '/login')
    page.get_by_label('Email').fill(who)
    page.get_by_label('Password').fill(pw)
    page.get_by_role('button', name='Sign in').click()
    page.wait_for_url(BASE + '/')
    page.wait_for_selector('article.ticket')

with sync_playwright() as p:
    # Set CHROME_PATH to use an installed Chrome instead of Playwright's bundled Chromium.
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'), args=['--no-sandbox'])
    ctx = browser.new_context(viewport={'width': 1360, 'height': 900}, device_scale_factor=1, timezone_id='Asia/Kolkata', locale='en-IN')
    page = ctx.new_page()
    page.on('console', lambda m: m.type == 'error' and print('CONSOLE', m.text))

    page.goto(BASE + '/login'); page.wait_for_selector('form')
    page.screenshot(path=f'{OUT}/01-login.png')
    page.goto(BASE + '/register'); page.wait_for_selector('form')
    page.screenshot(path=f'{OUT}/02-register.png')

    login(page, email, 'secret123')
    page.screenshot(path=f'{OUT}/03-events.png', full_page=True)

    page.get_by_label('Venue or city').fill('mumbai')
    page.get_by_role('button', name='Search').click()
    page.wait_for_timeout(600)
    page.screenshot(path=f'{OUT}/04-search.png', full_page=True)
    page.get_by_role('button', name='Clear filters').click(); page.wait_for_timeout(500)

    page.get_by_role('button', name='Book Hamlet (English)').click()
    page.get_by_role('button', name='Add a ticket').click()
    page.screenshot(path=f'{OUT}/05-book-dialog.png')
    page.get_by_label('Number of tickets').fill('9')
    page.get_by_role('button', name='Book 9 tickets').click()
    page.screenshot(path=f'{OUT}/06-book-validation.png')
    page.keyboard.press('Escape')

    page.goto(BASE + '/bookings'); page.wait_for_selector('article.ticket')
    page.screenshot(path=f'{OUT}/07-my-bookings.png', full_page=True)
    page.get_by_role('button', name='Cancel booking').first.click()
    page.screenshot(path=f'{OUT}/08-cancel-confirm.png')
    page.keyboard.press('Escape')

    page.get_by_role('button', name='Sign out').click()
    login(page, 'admin@example.com', 'Admin@12345')
    page.goto(BASE + '/admin'); page.wait_for_selector('table')
    page.screenshot(path=f'{OUT}/09-admin.png', full_page=True)
    page.get_by_role('button', name='New event').click()
    page.get_by_label('Event name').fill('Kite Festival Night Market')
    page.get_by_label('Event code').fill('SUNBURN-GOA')
    page.get_by_label('Venue').fill('Sabarmati Riverfront, Ahmedabad')
    page.get_by_label('Date and time').fill('2027-01-14T18:00')
    page.get_by_label('Ticket price (₹)').fill('250')
    page.get_by_label('Seats', exact=True).fill('400')
    page.get_by_role('button', name='Create event').click()
    page.wait_for_selector('[role=alert]')
    page.screenshot(path=f'{OUT}/10-admin-duplicate-code.png')
    page.keyboard.press('Escape')
    page.get_by_role('button', name='Add seats to Stand-up Night').click()
    page.screenshot(path=f'{OUT}/11-admin-add-seats.png')
    page.keyboard.press('Escape')

    mobile = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Kolkata', locale='en-IN')
    m = mobile.new_page()
    login(m, email, 'secret123')
    m.screenshot(path=f'{OUT}/12-mobile-events.png')
    m.goto(BASE + '/bookings'); m.wait_for_selector('article.ticket')
    m.screenshot(path=f'{OUT}/13-mobile-bookings.png')
    browser.close()
print('done')
