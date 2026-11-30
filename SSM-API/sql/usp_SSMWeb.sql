/*
  Procedures SSM-API calls where the desktop application has no SQL yet (frmSSMProductionsLOTReport, frmSSMDialogCheckFaultLOT,
  frmSSMItem, frmSSMRecipe, button ERP Production Order). Run this script in the database of each factory, then replace the
  RAISERROR of each procedure by the query on the PCS / ERP tables of that factory.

  Until a procedure exists, the page shows "CSDL nhà máy chưa có thủ tục ...". Until its query is written, the page shows the
  message of its RAISERROR. The commented SELECT of each procedure lists the columns the page reads (names and types);
  more columns are allowed, missing ones show empty.

  Dates: @FromDate / @ToDate are the first and the last day chosen (00:00), as the desktop gives them to its procedures:
  filter with  >= @FromDate AND < DATEADD(DAY, 1, @ToDate).
*/

-- ---------------------------------------------------------------------------------------------------------------------
-- Lô sản xuất PCS: lots of the date range.
-- Status: 0 Kế hoạch, 1 Đang sản xuất, 2 Hoàn tất, 3 Có lỗi, 9 Đã hủy.
IF OBJECT_ID('dbo.usp_SSMWeb_ProductionLots', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ProductionLots;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ProductionLots
  @FromDate DATETIME, @ToDate DATETIME, @ItemCode NVARCHAR(50) = NULL, @LotNumber NVARCHAR(50) = NULL, @Status INT = NULL
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_ProductionLots: chưa viết truy vấn lô sản xuất cho CSDL PCS của nhà máy này', 16, 1);
  /*
  SELECT LotNumber      NVARCHAR(50),   -- key of the lot
         ProductionDate DATETIME,
         ItemCode       NVARCHAR(50),   -- finished product
         ItemName       NVARCHAR(250),
         RecipeCode     NVARCHAR(50),
         Version        INT,
         Line           NVARCHAR(50),
         PlannedBatches INT, DoneBatches INT,
         PlannedQty     DECIMAL(18,3),  -- kg
         ActualQty      DECIMAL(18,3),  -- kg
         Faults         INT,            -- dosings over 20% or missing
         Status         INT
  FROM ...
  WHERE ProductionDate >= @FromDate AND ProductionDate < DATEADD(DAY, 1, @ToDate)
    AND (@ItemCode IS NULL OR ItemCode LIKE N'%' + @ItemCode + N'%' OR ItemName LIKE N'%' + @ItemCode + N'%')
    AND (@LotNumber IS NULL OR LotNumber LIKE N'%' + @LotNumber + N'%')
    AND (@Status IS NULL OR Status = @Status)
  ORDER BY ProductionDate DESC;
  */
END
GO

-- Batches of a lot ("List batches").
IF OBJECT_ID('dbo.usp_SSMWeb_ProductionBatches', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ProductionBatches;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ProductionBatches @LotNumber NVARCHAR(50)
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_ProductionBatches: chưa viết truy vấn mẻ cho CSDL PCS của nhà máy này', 16, 1);
  /*
  SELECT IdBatch INT, BatchNo INT, LotNumber NVARCHAR(50), StartTime DATETIME, EndTime DATETIME,
         Target DECIMAL(18,3), Actual DECIMAL(18,3),   -- kg of the batch
         DeviationPct DECIMAL(9,2),                    -- (Actual - Target) / Target * 100
         MaxDev DECIMAL(9,2),                          -- largest |deviation %| of an ingredient
         Faults INT                                    -- ingredients over 20% or missing
  FROM ... WHERE LotNumber = @LotNumber ORDER BY BatchNo;
  */
END
GO

-- "Check fault LOT": 3 result sets: the batch, the lines of its recipe, the dosings of the batch.
IF OBJECT_ID('dbo.usp_SSMWeb_CheckFaultBatch', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_CheckFaultBatch;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_CheckFaultBatch @LotNumber NVARCHAR(50), @IdBatch INT
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_CheckFaultBatch: chưa viết truy vấn kiểm tra lỗi mẻ cho CSDL PCS của nhà máy này', 16, 1);
  /*
  -- 1. the batch
  SELECT IdBatch, BatchNo, LotNumber, RecipeCode, Version, ItemCode, ItemName, StartTime, EndTime FROM ... ;
  -- 2. "List of production materials formula"
  SELECT LineNum INT, ItemCode, ItemName, Pct DECIMAL(9,3), Target DECIMAL(18,3), Scale NVARCHAR(50), Silo NVARCHAR(50) FROM ... ;
  -- 3. "List of production materials": one row per dosing (the API computes Result: Đạt / Vượt dung sai / Lỗi / Thiếu)
  SELECT DateTime DATETIME, ItemCode, ItemName, Scale, Silo, Target DECIMAL(18,3), Actual DECIMAL(18,3), DeviationPct DECIMAL(9,2) FROM ... ;
  */
END
GO

-- ---------------------------------------------------------------------------------------------------------------------
-- Vật tư ERP (frmSSMItem). ItemType: RM raw material, FG finished good, PK packing. The API pages the rows.
IF OBJECT_ID('dbo.usp_SSMWeb_ERPItems', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ERPItems;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ERPItems @Code NVARCHAR(50) = NULL, @Name NVARCHAR(100) = NULL, @ItemType NVARCHAR(10) = NULL
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_ERPItems: chưa viết truy vấn vật tư ERP cho nhà máy này', 16, 1);
  /*
  SELECT Code NVARCHAR(50), Name NVARCHAR(250), UOM NVARCHAR(20), ItemGroup NVARCHAR(100), ItemType NVARCHAR(10),
         Active INT, SyncDate DATETIME, SyncWho NVARCHAR(50)
  FROM ... ORDER BY Code;
  */
END
GO

-- Công thức ERP (frmSSMRecipe): "List version of recipe".
-- PCS database (checked on DHBD6638): the recipes of the ERP (Menta, usp_Menta_MasterData_SynRecipe) are copied into
--   Version (IdVer, IdCode = the product in Code, NumVersion, Validation = version in use, DateVersion, DateCreated) and
--   Formula (IdVer, IdCode = the raw material, Percentage, [Order], IdInFo = DosingType).
-- The recipe code is the code of the product. A version imported twice keeps one row: the one in use, else the newest.
-- Without @Code: one row per product (its version in use, else its newest), as usp_Recipe_GetList of the PCS; with @Code:
-- every version of the products whose code or name contains it.
-- BatchSize: Code.QBatch (batch of the mixer); Version.QBatch is the base of the ERP (1000 kg).
IF OBJECT_ID('dbo.usp_SSMWeb_ERPRecipes', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ERPRecipes;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ERPRecipes @Code NVARCHAR(50) = NULL
AS
BEGIN
  SET NOCOUNT ON;
  SET @Code = NULLIF(LTRIM(RTRIM(@Code)), N'');
  WITH v AS (
    SELECT v.IdVer, v.IdCode, v.NumVersion, v.Validation, v.DateVersion, v.DateCreated, v.QBatch,
           ROW_NUMBER() OVER (PARTITION BY v.IdCode, v.NumVersion ORDER BY v.Validation DESC, v.IdVer DESC) AS RnVersion,
           ROW_NUMBER() OVER (PARTITION BY v.IdCode ORDER BY v.Validation DESC, v.IdVer DESC) AS RnCode
    FROM dbo.Version AS v
  )
  SELECT c.Code AS RecipeCode, c.Name AS RecipeName, c.Code AS ItemCode,
         CASE WHEN v.NumVersion NOT LIKE N'%[^0-9]%' AND LEN(v.NumVersion) BETWEEN 1 AND 9 THEN CAST(v.NumVersion AS INT) END AS Version,
         CAST(COALESCE(NULLIF(c.QBatch, 0), NULLIF(v.QBatch, 0)) AS DECIMAL(18,3)) AS BatchSize,
         v.DateVersion AS ValidFrom, CAST(v.Validation AS INT) AS Active,
         (SELECT COUNT(*) FROM dbo.Formula AS f WHERE f.IdVer = v.IdVer) AS Lines,
         v.DateCreated AS SyncDate, v.IdVer
  FROM v INNER JOIN dbo.Code AS c ON c.IdCode = v.IdCode
  WHERE v.RnVersion = 1
    AND ((@Code IS NULL AND v.RnCode = 1) OR (@Code IS NOT NULL AND (c.Code LIKE N'%' + @Code + N'%' OR c.Name LIKE N'%' + @Code + N'%')))
  ORDER BY c.Code, CASE WHEN v.NumVersion NOT LIKE N'%[^0-9]%' AND LEN(v.NumVersion) BETWEEN 1 AND 9 THEN CAST(v.NumVersion AS INT) END DESC, v.IdVer DESC;
END
GO

-- Lines of a recipe version: 2 result sets, raw materials (layoutRM) then packing (LayoutPacking).
-- Version = NumVersion of the product @RecipeCode (the one in use, else the newest when imported twice).
-- Qty = Percentage of the batch of the mixer (Code.QBatch), as usp_RecipeDetail_GetRawMaterial; Scale = DosingType of the
-- line, Silo = the cells holding the raw material (Cell.IdCode). The PCS recipes have no packing: empty second result set.
IF OBJECT_ID('dbo.usp_SSMWeb_ERPRecipeDetail', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ERPRecipeDetail;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ERPRecipeDetail @RecipeCode NVARCHAR(50), @Version INT
AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @IdVer INT, @Batch DECIMAL(18,3);
  SELECT TOP (1) @IdVer = v.IdVer, @Batch = COALESCE(NULLIF(c.QBatch, 0), NULLIF(v.QBatch, 0), 0)
  FROM dbo.Version AS v INNER JOIN dbo.Code AS c ON c.IdCode = v.IdCode
  WHERE c.Code = @RecipeCode
    AND CASE WHEN v.NumVersion NOT LIKE N'%[^0-9]%' AND LEN(v.NumVersion) BETWEEN 1 AND 9 THEN CAST(v.NumVersion AS INT) END = @Version
  ORDER BY v.Validation DESC, v.IdVer DESC;

  SELECT f.[Order] AS LineNum, c.Code AS ItemCode, c.Name AS ItemName, CAST(f.Percentage AS DECIMAL(9,4)) AS Pct,
         CAST(f.Percentage * @Batch / 100 AS DECIMAL(18,3)) AS Qty, N'kg' AS UOM, d.Name AS Scale,
         STUFF((SELECT TOP (6) N', ' + ce.Name FROM dbo.Cell AS ce WHERE ce.IdCode = f.IdCode ORDER BY ce.Name
                FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1, 2, N'') AS Silo
  FROM dbo.Formula AS f
  LEFT JOIN dbo.Code AS c ON c.IdCode = f.IdCode
  LEFT JOIN dbo.DosingType AS d ON d.IdInFo = f.IdInFo
  WHERE f.IdVer = @IdVer
  ORDER BY f.[Order];

  SELECT CAST(NULL AS INT) AS LineNum, CAST(NULL AS NVARCHAR(50)) AS ItemCode, CAST(NULL AS NVARCHAR(250)) AS ItemName,
         CAST(NULL AS NVARCHAR(20)) AS UOM, CAST(NULL AS DECIMAL(18,3)) AS Qty
  WHERE 1 = 0;
END
GO

-- Lệnh sản xuất ERP (button ERP Production Order). Status: P planned, R released, L closed, C cancelled.
IF OBJECT_ID('dbo.usp_SSMWeb_ERPProductionOrders', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ERPProductionOrders;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ERPProductionOrders @FromDate DATETIME, @ToDate DATETIME, @Status NVARCHAR(5) = NULL
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_ERPProductionOrders: chưa viết truy vấn lệnh sản xuất ERP cho nhà máy này', 16, 1);
  /*
  SELECT DocEntry INT, DocNum NVARCHAR(50), ItemCode, ItemName, RecipeCode, Version INT, PlannedQty DECIMAL(18,3),
         CompletedQty DECIMAL(18,3), UOM, StartDate DATETIME, DueDate DATETIME, LotNumber NVARCHAR(50), Status NVARCHAR(5),
         Warehouse NVARCHAR(20), SyncDate DATETIME
  FROM ... WHERE StartDate >= @FromDate AND StartDate < DATEADD(DAY, 1, @ToDate) AND (@Status IS NULL OR Status = @Status)
  ORDER BY StartDate DESC;
  */
END
GO

-- "Sync Item" / "Sync": copies the ERP into SSM. @Kind = items | recipes | orders. Returns one row: Count, SyncDate.
IF OBJECT_ID('dbo.usp_SSMWeb_ERPSync', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ERPSync;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ERPSync @Kind NVARCHAR(20), @UserName NVARCHAR(50)
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_ERPSync: chưa viết đồng bộ ERP cho nhà máy này', 16, 1);
  /* ... copy, then:  SELECT @@ROWCOUNT AS Count, GETDATE() AS SyncDate; */
END
GO
