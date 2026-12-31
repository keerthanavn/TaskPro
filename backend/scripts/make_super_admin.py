"""Make an existing account a Super Admin, or reset its login code.

Run from the backend folder, on the server only:
    python -m scripts.make_super_admin you@example.com
    python -m scripts.make_super_admin you@example.com --reset-code
"""

import sys

from app.database import users_collection
from app.services import audit_service
from app.utils.accounts import find_by_email


def main(arguments):
    if not arguments or len(arguments) > 2:
        print(__doc__)
        return 1

    accounts = find_by_email(arguments[0])

    if len(accounts) != 1:
        print("Sign up with this email first." if not accounts else "Two accounts use this email.")
        return 1

    changes = {"$set": {"role": "super_admin", "status": "active"}}

    if "--reset-code" in arguments[1:]:
        changes["$unset"] = {"admin_mfa_secret": "", "admin_mfa_pending": "", "admin_mfa_last_step": ""}

    users_collection.update_one({"_id": accounts[0]["_id"]}, changes)
    audit_service.record(None, "Made Super Admin (server script)", accounts[0]["email"])
    print(f"{accounts[0]['email']} is now a Super Admin.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
