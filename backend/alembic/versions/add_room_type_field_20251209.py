"""add room_type field

Revision ID: add_room_type_20251209
Revises: add_term_field_20251209
Create Date: 2025-12-09

"""
from alembic import op
import sqlalchemy as sa
from typing import Union


# revision identifiers, used by Alembic.
revision = 'add_room_type_20251209'
down_revision: Union[str, None] = 'add_term_field_20251209'
branch_labels = None
depends_on = None


def upgrade():
    # Add room_type column with default 'lecture'
    op.add_column('rooms', sa.Column('room_type', sa.String(), nullable=False, server_default='lecture'))


def downgrade():
    # Remove room_type column
    op.drop_column('rooms', 'room_type')
