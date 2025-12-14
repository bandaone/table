"""drop term field

Revision ID: drop_term_field_20251213
Revises: add_room_type_20251209
Create Date: 2025-12-13

"""
from alembic import op
import sqlalchemy as sa
from typing import Union


# revision identifiers, used by Alembic.
revision = 'drop_term_field_20251213'
down_revision: Union[str, None] = 'add_room_type_20251209'
branch_labels = None
depends_on = None


def upgrade():
    # Drop term column
    op.drop_column('courses', 'term')


def downgrade():
    # Re-add term column
    op.add_column('courses', sa.Column('term', sa.Integer(), nullable=True))
