from datetime import date

from fastapi import APIRouter, BackgroundTasks, Depends

from app.schemas.team_schema import (
    InvitationReply,
    MemberInvite,
    MemberRoleUpdate,
    TeamCreate,
    TeamUpdate,
)
from app.schemas.team_task_schema import TeamTaskCreate
from app.services import notification_service, team_service, team_task_service
from app.utils.auth import get_current_user


router = APIRouter(
    prefix="/teams",
    tags=["Teams"]
)


# CREATE TEAM
@router.post("/")
def create_team(
    team: TeamCreate,
    current_user: dict = Depends(get_current_user)
):
    team_id = team_service.create_team(team, current_user)

    return {"message": "Team created successfully", "team_id": team_id}


# MY TEAMS AND INVITATIONS
@router.get("/")
def get_teams(current_user: dict = Depends(get_current_user)):
    return team_service.my_teams(current_user)


# TEAM DETAILS
@router.get("/{team_id}")
def get_team(
    team_id: str,
    current_user: dict = Depends(get_current_user)
):
    team, membership = team_service.require_member(team_id, current_user)

    return {
        **team_service.team_summary(team, membership),
        "my_user_id": str(current_user["_id"]),
        "members": team_service.list_members(team, membership),
    }


# UPDATE TEAM
@router.put("/{team_id}")
def update_team(
    team_id: str,
    team: TeamUpdate,
    current_user: dict = Depends(get_current_user)
):
    team_service.update_team(team_id, team, current_user)

    return {"message": "Team updated successfully"}


# ARCHIVE TEAM
@router.delete("/{team_id}")
def delete_team(
    team_id: str,
    current_user: dict = Depends(get_current_user)
):
    team_service.archive_team(team_id, current_user)

    return {"message": "Team deleted successfully"}


# INVITE BY EMAIL
@router.post("/{team_id}/members")
def invite_member(
    team_id: str,
    invite: MemberInvite,
    background: BackgroundTasks,
    current_user: dict = Depends(get_current_user)
):
    email_queued = team_service.invite_member(team_id, invite, current_user)

    # Send after the reply, so a slow mail server does not hold up the screen
    background.add_task(notification_service.deliver_pending)

    return {"message": "Invitation saved", "email_queued": email_queued}


# ACCEPT OR DECLINE
@router.post("/{team_id}/invitation")
def answer_invitation(
    team_id: str,
    reply: InvitationReply,
    current_user: dict = Depends(get_current_user)
):
    team_service.answer_invitation(team_id, reply.accept, current_user)

    return {"message": "Invitation accepted" if reply.accept else "Invitation declined"}


# CHANGE ROLE
@router.put("/{team_id}/members/{member_id}")
def change_role(
    team_id: str,
    member_id: str,
    update: MemberRoleUpdate,
    current_user: dict = Depends(get_current_user)
):
    team_service.change_role(team_id, member_id, update.role, current_user)

    return {"message": "Role updated"}


# REMOVE OR LEAVE
@router.delete("/{team_id}/members/{member_id}")
def remove_member(
    team_id: str,
    member_id: str,
    current_user: dict = Depends(get_current_user)
):
    team_service.remove_member(team_id, member_id, current_user)

    return {"message": "Member removed"}


# TEAM TASKS
@router.get("/{team_id}/tasks")
def get_team_tasks(
    team_id: str,
    current_user: dict = Depends(get_current_user)
):
    return team_task_service.list_tasks(team_id, current_user)


# CREATE AND ASSIGN A TEAM TASK
@router.post("/{team_id}/tasks")
def create_team_task(
    team_id: str,
    task: TeamTaskCreate,
    current_user: dict = Depends(get_current_user)
):
    task_id = team_task_service.create_task(team_id, task, current_user)

    return {"message": "Task created", "task_id": task_id}


# PROGRESS
@router.get("/{team_id}/progress")
def get_progress(
    team_id: str,
    today: date | None = None,
    current_user: dict = Depends(get_current_user)
):
    return team_task_service.progress(team_id, today, current_user)
