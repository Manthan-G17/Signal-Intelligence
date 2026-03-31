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

    def test_indextb_crawl_start(self):
        """Test starting IndexTB crawl"""
        success, response = self.run_test(
            "Start IndexTB Crawl",
            "POST",
            "indextb/crawl",
            200,
            data={"max_pages": 10, "recrawl_days": 7}
        )
        return success, response

    def test_indextb_status(self):
        """Test IndexTB crawl status"""
        success, response = self.run_test(
            "IndexTB Crawl Status",
            "GET",
            "indextb/status",
            200
        )
        return success, response

    def test_indextb_pages(self):
        """Test get crawled pages"""
        success, response = self.run_test(
            "Get IndexTB Pages",
            "GET",
            "indextb/pages",
            200
        )
        return success, response

    def test_whatsapp_integration_get(self):
        """Test get WhatsApp integration"""
        success, response = self.run_test(
            "Get WhatsApp Integration",
            "GET",
            "integrations/whatsapp",
            200
        )
        return success, response

    def test_whatsapp_integration_save(self):
        """Test save WhatsApp integration"""
        test_config = {
            "phone_number_id": "123456789",
            "access_token": "test_token_123",
            "webhook_verify_token": "test_verify_token",
            "business_account_id": "test_business_id"
        }
        success, response = self.run_test(
            "Save WhatsApp Integration",
            "PUT",
            "integrations/whatsapp",
            200,
            data={"config": test_config}
        )
        return success, response

    def test_whatsapp_integration_delete(self):
        """Test delete WhatsApp integration"""
        success, response = self.run_test(
            "Delete WhatsApp Integration",
            "DELETE",
            "integrations/whatsapp",
            200
        )
        return success, response

    def test_whatsapp_webhook_post(self):
        """Test WhatsApp webhook receive"""
        webhook_data = {
            "entry": [{
                "changes": [{
                    "field": "messages",
                    "value": {
                        "contacts": [{"wa_id": "919876543210", "profile": {"name": "Test User"}}],
                        "messages": [{
                            "id": "test_msg_123",
                            "from": "919876543210",
                            "type": "text",
                            "text": {"body": "Looking for 2BHK in Ahmedabad, budget 50L"},
                            "timestamp": "1640995200"
                        }]
                    }
                }]
            }]
        }
        success, response = self.run_test(
            "WhatsApp Webhook Receive",
            "POST",
            "whatsapp/webhook",
            200,
            data=webhook_data
        )
        return success, response

    def test_whatsapp_messages_get(self):
        """Test get WhatsApp messages"""
        success, response = self.run_test(
            "Get WhatsApp Messages",
            "GET",
            "whatsapp/messages",
            200
        )
        return success, response

    def test_indextb_scan_single(self):
        """Test single IndexTB page scan"""
        success, response = self.run_test(
            "IndexTB Single Page Scan",
            "POST",
            "scan/indextb",
            200,
            data={"url": "https://indextb.com/notice-board"}
        )
        return success, response

    def test_whatsapp_groups_add(self):
        """Test add WhatsApp group"""
        success, response = self.run_test(
            "Add WhatsApp Group",
            "POST",
            "whatsapp/groups",
            200,
            data={"name": "Test Real Estate Group", "group_id": "120363123456789012@g.us"}
        )
        return success, response

    def test_whatsapp_groups_list(self):
        """Test list WhatsApp groups"""
        success, response = self.run_test(
            "List WhatsApp Groups",
            "GET",
            "whatsapp/groups",
            200
        )
        return success, response

    def test_whatsapp_groups_delete(self, group_id):
        """Test delete WhatsApp group"""
        success, response = self.run_test(
            "Delete WhatsApp Group",
            "DELETE",
            f"whatsapp/groups/{group_id}",
            200
        )
        return success, response

    def test_whatsapp_send_to_groups(self):
        """Test send message to groups (requires multipart form data)"""
        # This test will simulate the multipart form data structure
        # In a real scenario, this would be tested with actual file upload
        import requests
        url = f"{self.base_url}/api/whatsapp/send-to-groups"
        headers = {}
        if self.token:
            headers['Authorization'] = f'Bearer {self.token}'
        
        # Simulate form data without actual file
        form_data = {
            'message': 'Test message from API test',
            'group_ids': '["test-group-id"]'
        }
        
        self.tests_run += 1
        print(f"\n🔍 Testing Send to Groups...")
        print(f"   URL: {url}")
        
        try:
            response = self.session.post(url, data=form_data, headers=headers)
            # Expect 400 because WhatsApp API is not configured in test
            success = response.status_code in [200, 400]
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code} (Expected 200 or 400 for unconfigured API)")
                try:
                    response_data = response.json()
                    return True, response_data
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected 200 or 400, got {response.status_code}")
                return False, {}
        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def check_no_em_dashes(self, text_content):
        """Check if text contains em dashes (—)"""
        if isinstance(text_content, dict):
            text_content = str(text_content)
        elif isinstance(text_content, list):
            text_content = str(text_content)
        
        em_dash_count = text_content.count('—')
        if em_dash_count > 0:
            print(f"⚠️  Found {em_dash_count} em dashes in response")
            return False
        return True

    def check_inr_billing(self, stats_response):
        """Check if billing is in INR format"""
        if isinstance(stats_response, dict) and 'est_billing_inr' in stats_response:
            billing_value = stats_response['est_billing_inr']
            print(f"   Billing field found: est_billing_inr = {billing_value}")
            return True
        else:
            print(f"❌ est_billing_inr field not found in response: {stats_response}")
            return False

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
        # Check for INR billing field
        if not tester.check_inr_billing(stats):
            print("❌ INR billing field check failed")
        # Check for em dashes
        if not tester.check_no_em_dashes(stats):
            print("❌ Found em dashes in dashboard stats")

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

    # Test new IndexTB endpoints
    print("\n🌐 Testing IndexTB Engine...")
    
    # Test IndexTB status
    success, status = tester.test_indextb_status()
    if not success:
        print("❌ IndexTB status failed")
    else:
        print(f"   Crawl status: {status}")

    # Test IndexTB pages
    success, pages = tester.test_indextb_pages()
    if not success:
        print("❌ IndexTB pages failed")
    else:
        print(f"   Crawled pages: {len(pages) if isinstance(pages, list) else 'N/A'}")

    # Test single page scan
    print("\n🔍 Testing IndexTB Single Page Scan (may take 5-15 seconds)...")
    success, scan_result = tester.test_indextb_scan_single()
    if not success:
        print("❌ IndexTB single scan failed")
    else:
        print(f"   Single scan result: Found {scan_result.get('leads_found', 0)} leads")

    # Test WhatsApp integration endpoints
    print("\n💬 Testing WhatsApp Integration...")
    
    # Test get integration
    success, integration = tester.test_whatsapp_integration_get()
    if not success:
        print("❌ Get WhatsApp integration failed")
    else:
        print(f"   Integration configured: {integration.get('configured', False)}")

    # Test save integration
    success, _ = tester.test_whatsapp_integration_save()
    if not success:
        print("❌ Save WhatsApp integration failed")

    # Test webhook receive
    success, _ = tester.test_whatsapp_webhook_post()
    if not success:
        print("❌ WhatsApp webhook failed")

    # Test get messages
    success, messages = tester.test_whatsapp_messages_get()
    if not success:
        print("❌ Get WhatsApp messages failed")
    else:
        print(f"   Messages: {messages.get('total', 0) if isinstance(messages, dict) else 'N/A'}")

    # Test delete integration (cleanup)
    success, _ = tester.test_whatsapp_integration_delete()
    if not success:
        print("❌ Delete WhatsApp integration failed")

    # Test new WhatsApp Groups functionality
    print("\n👥 Testing WhatsApp Groups CRUD...")
    
    # Test add group
    success, add_result = tester.test_whatsapp_groups_add()
    group_id = None
    if not success:
        print("❌ Add WhatsApp group failed")
    else:
        group_id = add_result.get('id') if isinstance(add_result, dict) else None
        print(f"   Group added with ID: {group_id}")

    # Test list groups
    success, groups_list = tester.test_whatsapp_groups_list()
    if not success:
        print("❌ List WhatsApp groups failed")
    else:
        group_count = len(groups_list) if isinstance(groups_list, list) else 0
        print(f"   Groups found: {group_count}")

    # Test delete group (if we have a group ID)
    if group_id:
        success, _ = tester.test_whatsapp_groups_delete(group_id)
        if not success:
            print("❌ Delete WhatsApp group failed")
        else:
            print("   Group deleted successfully")

    # Test send to groups endpoint
    success, send_result = tester.test_whatsapp_send_to_groups()
    if not success:
        print("❌ Send to groups endpoint failed")
    else:
        print("   Send to groups endpoint working (expected to fail without proper config)")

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