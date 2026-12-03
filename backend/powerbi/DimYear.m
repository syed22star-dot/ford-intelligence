let Source=Table.Distinct(Table.SelectColumns(Listings,{"year"})), Sorted=Table.Sort(Source,{{"year",Order.Ascending}}) in Sorted
