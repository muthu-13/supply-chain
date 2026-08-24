import asyncio
from sqlalchemy import text, select
from app.database import AsyncSessionLocal
from app.models.models import Shipment
from app.services.risk import calculate_risk, compare_risk

async def test():
    from app.main import run_migrations
    await run_migrations()
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Shipment).limit(1))
        shipment = result.scalar_one_or_none()
        print("TRACKING NUMBER:", shipment.tracking_number)
        risk_result = await calculate_risk(shipment, db)
        print("RISK_RESULT:", risk_result)
        compare_result = await compare_risk(shipment, db)
        print("COMPARE_RESULT:", compare_result)

if __name__ == '__main__':
    asyncio.run(test())

