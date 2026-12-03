let Source=Table.Distinct(Table.SelectColumns(Listings,{"transmission"})), Sorted=Table.Sort(Source,{{"transmission",Order.Ascending}}) in Sorted
