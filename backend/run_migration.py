import os
os.environ['POSTGRES_HOST'] = 'localhost'
os.environ['POSTGRES_PORT'] = '5433'

from alembic.config import Config
from alembic import command

os.chdir('c:/TIMETABLE/backend')
cfg = Config('alembic.ini')
command.upgrade(cfg, 'head')
print("Migration completed successfully!")
