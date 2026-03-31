import requests
import sys
import json
import time
from datetime import datetime

class IndustrialIntelligenceAPITester:
    def __init__(self, base_url="https://industrial-signals.preview.emergentagent.com"):
        self.base_url = base_url
        self.token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.session = requests.Session()

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.base_url}/api/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        if headers:
            test_headers.update(headers)
        if self.token:
            test_headers['Authorization'] = f'Bearer {self.token}'

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = self.session.get(url, headers=test_headers)
            elif method == 'POST':
                response = self.session.post(url, json=data, headers=test_headers)
            elif method == 'PUT':
                response = self.session.put(url, json=data, headers=test_headers)
            elif method == 'DELETE':
                response = self.session.delete(url, headers=test_headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    if isinstance(response_data, dict) and len(str(response_data)) < 500:
                        print(f"   Response: {response_data}")
                    return True, response_data
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_data = response.json()
                    print(f"   Error: {error_data}")
                except:
                    print(f"   Error: {response.text[:200]}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_login(self, email, password):
        """Test login and get token"""
        success, response = self.run_test(
            "Login",
            "POST",
            "auth/login",
            200,
            data={"email": email, "password": password}
        )
        if success and 'token' in response:
            self.token = response['token']
            print(f"   Token obtained: {self.token[:20]}...")
            return True
        return False

    def test_get_me(self):
        """Test get current user"""
        success, response = self.run_test(
            "Get Current User",
            "GET",
            "auth/me",
            200
        )
        return success, response

    def test_dashboard_stats(self):
        """Test dashboard stats"""
        success, response = self.run_test(
            "Dashboard Stats",
            "GET",
            "dashboard/stats",
            200
        )
        return success, response

    def test_whatsapp_scan(self):
        """Test WhatsApp text scanning"""
        sample_text = "Looking for 50000 sqft warehouse near Sanand GIDC for auto parts storage. Immediate requirement. Contact: 9876543210"
        success, response = self.run_test(
            "WhatsApp Scan",
            "POST",
            "scan/whatsapp",
            200,
            data={"text": sample_text}
        )
        return success, response

    def test_get_leads(self):
        """Test get leads"""
        success, response = self.run_test(
            "Get Leads",
            "GET",
            "leads",
            200
        )
        return success, response

    def test_get_activity(self):
        """Test get activity"""
        success, response = self.run_test(
            "Get Activity",
            "GET",
            "activity",
            200
        )
        return success, response

    def test_change_password(self):
        """Test change password (and change back)"""
        # First change password
        success1, _ = self.run_test(
            "Change Password",
            "PUT",
            "auth/change-password",
            200,
            data={"current_password": "Manthan@123", "new_password": "TempPass123"}
        )
        
        if success1:
            # Change back to original
            success2, _ = self.run_test(
                "Change Password Back",
                "PUT",
                "auth/change-password",
                200,
                data={"current_password": "TempPass123", "new_password": "Manthan@123"}
            )
            return success1 and success2
        return False

    def test_logout(self):
        """Test logout"""
        success, _ = self.run_test(
            "Logout",
            "POST",
            "auth/logout",
            200
        )
        return success

def main():
    print("🚀 Starting Industrial Intelligence API Tests")
    print("=" * 60)
    
    # Setup
    tester = IndustrialIntelligenceAPITester()
    
    # Test credentials from test_credentials.md
    admin_email = "gohel.manthan@elevaite.in"
    admin_password = "Manthan@123"

    # Run authentication tests
    print("\n📋 AUTHENTICATION TESTS")
    print("-" * 30)
    
    if not tester.test_login(admin_email, admin_password):
        print("❌ Login failed, stopping tests")
        return 1

    # Test get current user
    success, user_data = tester.test_get_me()
    if not success:
        print("❌ Get current user failed")
        return 1

    # Run core functionality tests
    print("\n📋 CORE FUNCTIONALITY TESTS")
    print("-" * 30)
    
    # Test dashboard stats
    success, stats = tester.test_dashboard_stats()
    if not success:
        print("❌ Dashboard stats failed")
    else:
        print(f"   Current stats: {stats}")

    # Test WhatsApp scanning (AI functionality)
    print("\n🤖 Testing AI Scanning (may take 5-15 seconds)...")
    success, scan_result = tester.test_whatsapp_scan()
    if not success:
        print("❌ WhatsApp scan failed")
    else:
        print(f"   Scan result: Found {scan_result.get('leads_found', 0)} leads")

    # Test leads retrieval
    success, leads = tester.test_get_leads()
    if not success:
        print("❌ Get leads failed")
    else:
        print(f"   Total leads: {len(leads) if isinstance(leads, list) else 'N/A'}")

    # Test activity log
    success, activity = tester.test_get_activity()
    if not success:
        print("❌ Get activity failed")
    else:
        print(f"   Activity entries: {len(activity) if isinstance(activity, list) else 'N/A'}")

    # Test password change
    print("\n🔐 Testing Password Change...")
    if not tester.test_change_password():
        print("❌ Password change failed")

    # Test logout
    if not tester.test_logout():
        print("❌ Logout failed")

    # Print final results
    print("\n" + "=" * 60)
    print(f"📊 FINAL RESULTS")
    print(f"Tests passed: {tester.tests_passed}/{tester.tests_run}")
    print(f"Success rate: {(tester.tests_passed/tester.tests_run*100):.1f}%")
    
    if tester.tests_passed == tester.tests_run:
        print("🎉 All tests passed!")
        return 0
    else:
        print("⚠️  Some tests failed")
        return 1

if __name__ == "__main__":
    sys.exit(main())