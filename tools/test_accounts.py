"""Run from repo root after cargo build. Requires Python Playwright and Chrome."""
from email import policy
from email.parser import BytesParser
import re
import os
import secrets
import subprocess
import tempfile
import time
import socket
from contextlib import ExitStack
from pathlib import Path
from playwright.sync_api import sync_playwright

url = 'http://127.0.0.1:5180'
password = secrets.token_urlsafe(20)


def start(stack, command, env, port):
    proc = subprocess.Popen(command, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    stack.callback(proc.wait)
    stack.callback(proc.terminate)
    for _ in range(300):
        if proc.poll() is not None:
            raise RuntimeError(proc.stdout.read().decode(errors='replace'))
        try:
            with socket.create_connection(('127.0.0.1', port), timeout=.1):
                return
        except OSError:
            time.sleep(.05)
    raise RuntimeError(f'Server did not start on port {port}')


def login(page, name):
    page.goto(url + '/admin/users')
    page.fill('[name=login]', name)
    page.fill('[name=password]', password)
    page.click('button.btn-primary')


def receive_code(page, address):
    page.fill('[name=email]', address)
    page.get_by_text('인증번호 받기', exact=True).click()
    page.get_by_text('개발 모드', exact=False).wait_for()
    for path in Path(directory).glob('*.eml'):
        msg = BytesParser(policy=policy.default).parsebytes(path.read_bytes())
        if str(msg['To']) == address:
            return re.search(r'[0-9]{6}', msg.get_content()).group()
    raise AssertionError('Verification email missing')


with ExitStack() as stack:
    for port in (5180, 8080):
        with socket.socket() as probe:
            probe.bind(('127.0.0.1', port))
    directory = stack.enter_context(tempfile.TemporaryDirectory())
    lib = next(Path('server/target/debug/build').glob('libduckdb-sys-*/out/duckdb.dll'))
    env = dict(os.environ, PATH=str(lib.resolve().parent) + os.pathsep + os.environ['PATH'],
               CODETTEUL_PROFILE='dev', CODETTEUL_CONFIG_DIR=str(Path('server/config').resolve()),
               CODETTEUL_MAIL__MODE='local', CODETTEUL_MAIL__OUTBOX=directory,
               JWT_SECRET=secrets.token_hex(32), INITIAL_ADMIN_PASSWORD=password,
               CODETTEUL_DATABASE__DUCKDB_PATH=str(Path(directory) / 'test.duckdb'),
               CODETTEUL_SERVER__BIND_ADDR='127.0.0.1:8080', CODETTEUL_SERVER__COOKIE_SECURE='false')
    start(stack, [str(Path('server/target/debug/codetteul.exe').resolve())], env, 8080)
    start(stack, ['node', 'web/node_modules/vite/bin/vite.js', 'web', '--host', '127.0.0.1'], os.environ, 5180)
    pw = stack.enter_context(sync_playwright())
    browser = pw.chromium.launch(channel='chrome')
    stack.callback(browser.close)
    admin = browser.new_page(viewport={'width': 375, 'height': 812})
    admin.set_default_timeout(5000)
    admin.on('pageerror', lambda e: print(e))
    login(admin, 'admin')
    admin.get_by_text('사용자 추가').click()
    admin.fill('dialog [name=login]', 'tester')
    admin.fill('dialog [name=name]', '테스터')
    admin.fill('dialog [name=team]', '개발팀')
    admin.fill('dialog [name=password]', password)
    admin.get_by_text('저장', exact=True).click()
    admin.wait_for_selector('[aria-label="tester 수정"]')
    assert admin.evaluate('document.documentElement.scrollWidth <= innerWidth')
    admin.reload()
    admin.fill('[aria-label="사용자 검색"]', '개발팀')
    admin.wait_for_selector('[aria-label="tester 수정"]')
    assert admin.locator('.user-list li').count() == 1
    users = url + '/api/admin/users'
    records = admin.request.get(users).json()
    assert len(records) == 2
    assert all('password_hash' not in u for u in records)
    assert admin.request.post(users, data=dict(records[0], password=password)).status == 409
    assert admin.request.put(users + '/1', data=dict(records[1], password='', admin=False)).status == 400
    member = browser.new_page()
    member.set_default_timeout(5000)
    assert member.request.get(users).status == 401
    login(member, 'tester')
    member.wait_for_url(url + '/')
    member.click('.avatar-btn')
    assert not member.get_by_text('분류 관리').count() and not member.get_by_text('사용자 관리').count()
    assert member.request.get(users).status == 403
    assert member.request.put(users + '/2', data=dict(records[0], password='', admin=True)).status == 403
    admin.click('[aria-label="tester 수정"]')
    admin.select_option('select[name=status]', 'disabled')
    admin.get_by_text('저장', exact=True).click()
    admin.wait_for_selector('.account-disabled')
    assert member.request.get(url + '/api/me').status == 401
    login(member, 'tester')
    member.wait_for_selector('[role=alert]')
    updated = dict(records[0], active=True, admin=True, password=secrets.token_urlsafe(20))
    assert admin.request.put(users + '/2', data=updated).status == 204
    assert member.request.post(url + '/api/login', data=dict(login='tester', password=password)).status == 401
    assert member.request.post(url + '/api/login', data=updated).status == 200
    assert member.request.get(users).status == 200
    assert admin.request.put(users + '/2', data=dict(updated, admin=False, password='')).status == 204
    assert member.request.get(users).status == 403

    # 분류 관리: 기본 분류(DML), 추가·이름 변경·순서·숨김, 권한과 검증
    categories = url + '/api/categories'
    cats = url + '/api/admin/categories'
    defaults = admin.request.get(categories).json()
    assert len(defaults) == 13 and all(c['active'] for c in defaults)
    assert [c['code'] for c in defaults if c['name'] == '스킬'] == ['work-skill', 'nonwork-skill']
    assert member.request.get(categories).status == 200
    assert member.request.post(cats, data=dict(code='qa', division='work', name='QA')).status == 403
    admin.click('.avatar-btn')
    admin.get_by_role('menuitem', name='분류 관리').click()
    admin.wait_for_url(url + '/admin/categories')
    admin.locator('.category-group').first.get_by_text('분류 추가').click()
    admin.fill('dialog [name=name]', '품질과 테스트')
    admin.fill('dialog [name=code]', 'qa-test')
    admin.get_by_text('저장', exact=True).click()
    admin.wait_for_selector('[aria-label="품질과 테스트 위로"]')
    assert admin.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert admin.request.post(cats, data=dict(code='qa-test', division='nonwork', name='다른 이름')).status == 409
    assert admin.request.post(cats, data=dict(code='qa2', division='work', name='품질과 테스트')).status == 409
    assert admin.request.post(cats, data=dict(code='Bad Code', division='work', name='x')).status == 400
    assert admin.request.post(cats, data=dict(code='qa3', division='etc', name='x')).status == 400
    admin.click('[aria-label="품질과 테스트 위로"]')
    admin.get_by_text('순서를 바꿨어요.').wait_for()
    work = [c['code'] for c in admin.request.get(categories).json() if c['division'] == 'work']
    assert work[-3:] == ['docs', 'qa-test', 'work-skill'], work
    assert admin.request.put(cats, data=dict(division='work', codes=['docs'])).status == 409
    admin.click('[aria-label="품질과 테스트 이름 변경"]')
    assert admin.get_attribute('dialog [name=code]', 'readonly') is not None
    admin.fill('dialog [name=name]', 'QA와 테스트')
    admin.get_by_text('저장', exact=True).click()
    admin.wait_for_selector('[aria-label="QA와 테스트 숨기기"]')
    member.goto(url + '/work')
    member.locator('.menubar').get_by_role('link', name='QA와 테스트').wait_for()
    admin.click('[aria-label="QA와 테스트 숨기기"]')
    admin.wait_for_selector('[aria-label="QA와 테스트 보이기"]')
    member.reload()
    member.locator('.menubar').get_by_text('트렌딩').wait_for()
    assert not member.locator('.menubar').get_by_text('QA와 테스트').count()  # 칩과 모바일 선택 상자 모두
    assert member.request.put(cats + '/qa-test', data=dict(name='x', active=True)).status == 403
    assert admin.request.put(cats + '/none', data=dict(name='x', active=True)).status == 404
    nonwork = [c for c in admin.request.get(categories).json() if c['division'] == 'nonwork']
    for c in nonwork[:-1]:
        assert admin.request.put(cats + '/' + c['code'], data=dict(name=c['name'], active=False)).status == 200
    last = nonwork[-1]
    assert admin.request.put(cats + '/' + last['code'], data=dict(name=last['name'], active=False)).status == 400
    for c in nonwork[:-1]:
        assert admin.request.put(cats + '/' + c['code'], data=dict(name=c['name'], active=True)).status == 200

    # 검색: 상단 검색창('/' 키) → 결과 화면, 탭, 결과 없음
    member.goto(url + '/ideas')
    member.wait_for_selector('.idea-item')
    member.keyboard.press('/')
    member.keyboard.type('배포')
    member.keyboard.press('Enter')
    member.wait_for_url(url + '/search?q=%EB%B0%B0%ED%8F%AC')
    member.wait_for_selector('.work-card')
    assert member.locator('.work-card').count() >= 1
    member.get_by_role('tab', name='아이디어').click()
    member.wait_for_selector('.idea-item')
    member.goto(url + '/search?q=' + 'zzz-없는-검색어')
    member.get_by_text('들어간 작업물이 없어요', exact=False).wait_for()

    # 아이디어 '찾아요': 메뉴, 목록 필터, 중복 버튼 제거, 올리기 종류 선택
    member.goto(url + '/ideas')
    member.wait_for_selector('.idea-item')
    assert not member.locator('.page-head').get_by_text('아이디어 올리기').count()
    member.locator('.menubar').get_by_role('link', name='찾아요').click()
    member.wait_for_url(url + '/ideas?kind=request')
    member.wait_for_selector('h1:text-is("찾아요")')
    tags = member.locator('.idea-item .kind').all_inner_texts()
    assert tags and all(t == '찾아요' for t in tags), tags
    member.goto(url + '/new?tab=idea')
    assert member.get_attribute('[role=radio]:has-text("제안해요")', 'aria-checked') == 'true'
    member.click('[role=radio]:has-text("찾아요")')
    member.fill('#i-title', '배포 알림을 메신저로 보내 주는 기능을 구현해 주세요')
    member.fill('#i-body', '배포가 끝나면 채널에 결과와 변경 내역을 자동으로 올려 주면 좋겠어요.')
    member.get_by_role('button', name='아이디어 올리기').click()
    member.wait_for_url(url + '/ideas/*')
    assert member.locator('.detail-head .kind').inner_text() == '찾아요'
    # 시안 데이터는 새로고침하면 사라지므로 앱 안의 메뉴로 이동해서 확인한다.
    member.locator('.menubar').get_by_role('link', name='아이디어').click()
    member.locator('.menubar').get_by_role('link', name='찾아요').click()
    member.get_by_text('배포 알림을 메신저로', exact=False).wait_for()
    admin.click('.avatar-btn')
    admin.get_by_text('로그아웃').click()
    admin.wait_for_url(url + '/login')
    assert admin.request.get(users).status == 401
    visitor = browser.new_page(viewport={'width': 375, 'height': 812})
    visitor.set_default_timeout(7000)
    visitor.goto(url + '/ideas')
    visitor.get_by_role('link', name='회원가입').click()
    visitor.wait_for_url(url + '/signup')
    assert visitor.evaluate('document.documentElement.scrollWidth <= innerWidth')
    code = receive_code(visitor, 'member@example.com')
    assert visitor.request.post(url + '/api/email-code', data=dict(email='member@example.com', profile=False)).status == 429
    visitor.fill('[name=emailCode]', code)
    visitor.fill('[name=login]', 'tester')
    visitor.fill('[name=name]', '가입테스트')
    visitor.fill('[name=password]', password)
    visitor.fill('[name=confirm]', password + 'x')
    visitor.click('button.btn-primary')
    visitor.get_by_text('비밀번호가 일치하지 않아요.', exact=False).wait_for()
    visitor.fill('[name=confirm]', password)
    visitor.fill('[name=emailCode]', str((int(code) + 1) % 1000000).zfill(6))
    visitor.click('button.btn-primary')
    visitor.get_by_text('인증번호가 다르거나', exact=False).wait_for()
    visitor.fill('[name=emailCode]', code)
    visitor.click('button.btn-primary')
    visitor.get_by_text('이미 사용 중인 아이디예요.').wait_for()
    visitor.fill('[name=login]', 'new.user')
    visitor.click('button.btn-primary')
    visitor.wait_for_url(url + '/login')
    assert visitor.input_value('[name=login]') == 'new.user'
    visitor.fill('[name=password]', password)
    visitor.click('button.btn-primary')
    visitor.wait_for_url(url + '/ideas')
    assert visitor.request.get(users).status == 403
    assert visitor.request.get(url + '/api/me').json()['admin'] is False
    visitor.goto(url + '/')
    visitor.click('.avatar-btn')
    visitor.get_by_text('내 정보 설정').click()
    visitor.get_by_text('인증 완료', exact=True).wait_for()
    replacement = receive_code(visitor, 'change@example.com')
    visitor.fill('[name=emailCode]', str((int(replacement) + 1) % 1000000).zfill(6))
    visitor.click('dialog .btn-primary')
    visitor.get_by_text('인증번호가 다르거나', exact=False).wait_for()
    assert visitor.request.get(url + '/api/me').json()['email'] == 'member@example.com'
    visitor.fill('[name=emailCode]', replacement)
    visitor.fill('dialog [name=name]', '수정테스트')
    visitor.fill('dialog [name=team]', '기획팀')
    visitor.click('dialog .btn-primary')
    visitor.wait_for_selector('[aria-label="수정테스트 메뉴"]')
    assert visitor.request.get(url + '/api/me').json()['email'] == 'change@example.com'
    visitor.reload()
    visitor.click('[aria-label="수정테스트 메뉴"]')
    visitor.get_by_text('기획팀', exact=True).first.wait_for()
    visitor.get_by_text('내 정보 설정').click()
    visitor.get_by_text('비밀번호 변경', exact=True).click()
    second = browser.new_page()
    credentials = dict(login='new.user', password=password)
    assert second.request.post(url + '/api/login', data=credentials).status == 200
    new_password = secrets.token_urlsafe(20)
    visitor.fill('[name=currentPassword]', password + 'x')
    visitor.fill('[name=newPassword]', new_password)
    visitor.fill('[name=confirm]', new_password + 'x')
    visitor.click('dialog .btn-primary')
    visitor.get_by_text('새 비밀번호가 일치하지 않아요.').wait_for()
    visitor.fill('[name=confirm]', new_password)
    visitor.click('dialog .btn-primary')
    visitor.get_by_text('현재 비밀번호가 일치하지 않아요.').wait_for()
    visitor.fill('[name=currentPassword]', password)
    visitor.click('dialog .btn-primary')
    visitor.wait_for_selector('dialog', state='detached')
    assert visitor.request.get(url + '/api/me').status == 200
    assert second.request.get(url + '/api/me').status == 401
    assert second.request.post(url + '/api/login', data=credentials).status == 401
    credentials['password'] = new_password
    assert second.request.post(url + '/api/login', data=credentials).status == 200
    print('Account, signup, profile, category, search and idea checks passed')
