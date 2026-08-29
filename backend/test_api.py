import urllib.request
import json
import urllib.error

data = json.dumps({'email': 'test3@test.com', 'password': 'test', 'full_name': 'test'}).encode()
req = urllib.request.Request('http://localhost:8000/api/auth/register', data=data, headers={'Content-Type': 'application/json'})
try:
    resp = urllib.request.urlopen(req)
    print(resp.read())
except urllib.error.HTTPError as e:
    print(f"Error {e.code}: {e.read().decode()}")
