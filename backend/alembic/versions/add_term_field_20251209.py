"""Add term field to courses

Revision ID: add_term_field_20251209
Revises: 75b6d8a9f123
Create Date: 2025-12-09 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'add_term_field_20251209'
down_revision: Union[str, None] = '75b6d8a9f123'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add term column as nullable to allow legacy data and courses without term assignment
    op.add_column('courses', sa.Column('term', sa.Integer(), nullable=True))


def downgrade() -> None:
    # Remove the term column
    op.drop_column('courses', 'term')
