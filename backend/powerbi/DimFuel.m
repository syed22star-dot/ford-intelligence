let Source=Table.Distinct(Table.SelectColumns(Listings,{"fuelType"})), Sorted=Table.Sort(Source,{{"fuelType",Order.Ascending}}) in Sorted
